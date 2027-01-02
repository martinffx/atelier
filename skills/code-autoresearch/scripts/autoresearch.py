#!/usr/bin/env python3
"""Control script for an unattended autoresearch loop (stdlib only).

An agent edits code, then calls `experiment` once. This script owns
measure -> decide -> commit/revert -> log. State lives in <repo>/.autoresearch/,
which is git-excluded so reverts never touch it and commits never include it.

  init --metric NAME --direction lower|higher --scope PREFIX [PREFIX ...]
       [--min-delta PCT] [--budget N] [--max-minutes M] [--target X]
  experiment --hypothesis TEXT
  status

Every command prints one JSON line on stdout. Errors: message on stderr, exit 2.
"""
import argparse
import hashlib
import json
import math
import os
import re
import signal
import statistics
import subprocess
import sys
import time

STATE = ".autoresearch"
METRIC_RE = re.compile(r"^METRIC\s+([^\s=]+)=(\S+)\s*$", re.M)
PLATEAU_FLAG, PLATEAU_STOP, CRASH_STREAK = 10, 20, 3


class Fail(Exception):
    """A user-facing error: reported on stderr, exit 2, nothing logged."""


def git(repo, *args):
    p = subprocess.run(["git", *args], cwd=repo, capture_output=True, text=True)
    if p.returncode != 0:
        raise Fail(f"git {' '.join(args)} failed: {p.stderr.strip()}")
    return p.stdout


def repo_root():
    p = subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True)
    if p.returncode != 0:
        raise Fail("not inside a git repository")
    repo = p.stdout.strip()
    if git(repo, "ls-files", "--", STATE) or git(repo, "ls-tree", "HEAD", "--", STATE):
        raise Fail(f"tracked {STATE} state is unsafe")
    return repo, verify_branch(repo)


def verify_branch(repo):
    branch = git(repo, "rev-parse", "--abbrev-ref", "HEAD").strip()
    if not branch.startswith("autoresearch/"):
        raise Fail(f"branch must start with autoresearch/ (on {branch})")
    return branch


def head(repo):
    return git(repo, "rev-parse", "--short", "HEAD").strip()


def state_path(repo, name):
    return os.path.join(repo, STATE, name)


def sha256(path):
    if not os.path.exists(path):
        return None
    with open(path, "rb") as fh:
        return hashlib.sha256(fh.read()).hexdigest()


def load_config(repo):
    try:
        with open(state_path(repo, "config.json")) as fh:
            return json.load(fh)
    except FileNotFoundError:
        raise Fail("no config.json: run init first")


def save_config(repo, cfg):
    with open(state_path(repo, "config.json"), "w") as fh:
        json.dump(cfg, fh, indent=2)


def read_log(repo):
    try:
        with open(state_path(repo, "log.jsonl")) as fh:
            return [json.loads(line) for line in fh if line.strip()]
    except FileNotFoundError:
        return []


def append_log(repo, rows):
    with open(state_path(repo, "log.jsonl"), "a") as fh:
        for row in rows:
            fh.write(json.dumps(row) + "\n")


def porcelain(repo):
    """Return [(xy, [paths])] for every change, untracked files listed individually."""
    parts = git(repo, "status", "--porcelain", "-z", "-uall").split("\0")
    entries, i = [], 0
    while i < len(parts) and parts[i]:
        xy, paths = parts[i][:2], [parts[i][3:]]
        if "R" in xy or "C" in xy:
            i += 1
            paths.append(parts[i])
        entries.append((xy, paths))
        i += 1
    return entries


def revert(repo, entries):
    tracked = [p for xy, paths in entries if xy != "??" for p in paths]
    untracked = [p for xy, paths in entries if xy == "??" for p in paths]
    if tracked:
        git(repo, "--literal-pathspecs", "restore", "--source=HEAD", "--staged", "--worktree", "--", *tracked)
    if untracked:
        git(repo, "--literal-pathspecs", "clean", "-f", "--", *untracked)


def in_scope(path, scope):
    return any(path == s.rstrip("/") or path.startswith(s.rstrip("/") + "/") for s in scope)


def run_script(repo, name, timeout_s, log_mode):
    """Run `bash <script>` in repo root. Returns (ok, seconds, output). Output also goes to run.log."""
    start = time.time()
    with open(state_path(repo, "run.log"), log_mode) as out:
        proc = subprocess.Popen(["bash", state_path(repo, name)], cwd=repo, stdout=out,
                                stderr=subprocess.STDOUT, start_new_session=True)
        try:
            ok = proc.wait(timeout=timeout_s) == 0
        except subprocess.TimeoutExpired:
            os.killpg(proc.pid, signal.SIGKILL)
            proc.wait()
            ok = False
    with open(state_path(repo, "run.log"), errors="replace") as fh:
        text = fh.read()
    return ok, time.time() - start, text


def parse_metrics(text):
    metrics = {}
    for name, raw in METRIC_RE.findall(text):
        try:
            val = float(raw)
        except ValueError:
            continue
        if math.isfinite(val):
            metrics[name] = int(val) if val == int(val) else val
    return metrics


def measure(repo, cfg_metric, timeout_s, has_checks):
    """Run measure then checks. Returns (status, value, metrics, seconds); status is ok|crash|checks_failed."""
    ok, secs, text = run_script(repo, "measure.sh", timeout_s, "wb")
    metrics = parse_metrics(text)
    if not ok or cfg_metric not in metrics:
        return "crash", None, metrics, secs
    if has_checks:
        # review-decision: Approved scripts and the code they invoke are trusted
        # to leave run scripts unchanged. Reconsider if untrusted benchmarks
        # are allowed.
        ok, csecs, _ = run_script(repo, "checks.sh", timeout_s, "ab")
        secs += csecs
        if not ok:
            return "checks_failed", metrics[cfg_metric], metrics, secs
    return "ok", metrics[cfg_metric], metrics, secs


def pct(num, best):
    return num / abs(best) * 100 if best else num * 100


def delta_pct(direction, best, m):
    return pct(best - m if direction == "lower" else m - best, best)


def better(direction, a, b):
    return min(a, b) if direction == "lower" else max(a, b)


def net_deleted(repo, entries):
    deleted = 0
    for line in git(repo, "diff", "--numstat", "HEAD").splitlines():
        add, dele, _ = line.split("\t", 2)
        if add.isdigit() and dele.isdigit():
            deleted += int(dele) - int(add)
    for xy, paths in entries:
        if xy == "??":
            try:
                with open(os.path.join(repo, paths[0]), "rb") as fh:
                    deleted -= fh.read().count(b"\n")
            except OSError:
                pass
    return deleted


def no_keep_streak(rows):
    streak = 0
    for row in reversed([r for r in rows if r["status"] != "baseline"]):
        if row["status"] == "keep":
            break
        streak += 1
    return streak


def stop_reason(cfg, rows, elapsed_minutes):
    runs = [r for r in rows if r["status"] != "baseline"]
    if len(runs) >= cfg["budget"]:
        return "budget"
    if cfg["max_minutes"] is not None and elapsed_minutes >= cfg["max_minutes"]:
        return "time"
    t = cfg["target"]
    if t is not None and (cfg["best"] <= t if cfg["direction"] == "lower" else cfg["best"] >= t):
        return "target"
    if len(runs) >= CRASH_STREAK and all(r["status"] == "crash" for r in runs[-CRASH_STREAK:]):
        return "crash_streak"
    if no_keep_streak(rows) >= PLATEAU_STOP:
        return "plateau"
    return None


def ensure_excluded(repo):
    path = os.path.join(repo, git(repo, "rev-parse", "--git-path", "info/exclude").strip())
    os.makedirs(os.path.dirname(path), exist_ok=True)
    existing = open(path).read() if os.path.exists(path) else ""
    if STATE + "/" not in existing.splitlines():
        with open(path, "a") as fh:
            fh.write(("" if existing.endswith("\n") or not existing else "\n") + STATE + "/\n")


def cmd_init(args):
    repo, _ = repo_root()
    if os.path.exists(state_path(repo, "config.json")):
        raise Fail("config.json already exists")
    ensure_excluded(repo)
    if porcelain(repo):
        raise Fail("working tree is not clean")
    if not os.path.exists(state_path(repo, "measure.sh")):
        raise Fail(f"{STATE}/measure.sh is required")
    hashes = {"measure": sha256(state_path(repo, "measure.sh")),
              "checks": sha256(state_path(repo, "checks.sh"))}
    has_checks = hashes["checks"] is not None
    rows, values, durations = [], [], []
    for i in range(3):
        status, value, metrics, secs = measure(repo, args.metric, None, has_checks)
        if status != "ok":
            raise Fail(f"baseline run {i + 1} failed ({status}); see {STATE}/run.log")
        values.append(value)
        durations.append(secs)
        rows.append({"run": 0, "ts": time.time(), "commit": head(repo), "status": "baseline",
                     "metric": value, "metrics": metrics, "delta_pct": None,
                     "hypothesis": None, "seconds": round(secs, 3)})
    baseline = statistics.median(values)
    spread = pct(max(values) - min(values), baseline)
    min_delta = args.min_delta if args.min_delta is not None else max(1.0, 2 * spread)
    timeout_s = max(10.0, 3 * max(durations))
    cfg = {
        "metric": args.metric, "direction": args.direction, "scope": args.scope,
        "min_delta": min_delta, "budget": args.budget, "max_minutes": args.max_minutes,
        "target": args.target, "timeout_s": timeout_s, "hashes": hashes,
        "baseline": baseline, "best": baseline, "best_commit": head(repo),
        "started_at": time.time()}
    cfg["stopped"] = stop_reason(cfg, rows, 0)
    save_config(repo, cfg)
    append_log(repo, rows)
    return {"baseline": baseline, "spread_pct": spread, "min_delta": min_delta,
            "timeout_s": timeout_s, "stopped": cfg["stopped"]}


def decide(delta, min_delta, deleted):
    if delta > min_delta or (delta >= -min_delta and deleted > 0):
        return "keep"
    return "discard"


def verify_head(repo, rows):
    expected = next((r["commit"] for r in reversed(rows) if r["status"] in ("keep", "baseline")), None)
    if head(repo) != expected:
        raise Fail("HEAD differs from the last keep or baseline")


def verify_run(repo, cfg, rows):
    verify_head(repo, rows)
    best = cfg["baseline"]
    for row in rows:
        if row["status"] == "keep":
            best = better(cfg["direction"], best, row["metric"])
    if best != cfg["best"]:
        raise Fail("configured best differs from the experiment log")


def cmd_experiment(args):
    repo, branch = repo_root()
    cfg = load_config(repo)
    if cfg["stopped"]:
        raise Fail(f"loop already stopped: {cfg['stopped']}")
    entries = porcelain(repo)
    if not entries:
        raise Fail("no changes to evaluate")
    rows = read_log(repo)
    verify_run(repo, cfg, rows)
    start = time.time()
    row = {"run": sum(r["status"] != "baseline" for r in rows) + 1, "ts": start, "commit": None,
           "status": None, "metric": None, "metrics": {}, "delta_pct": None,
           "hypothesis": args.hypothesis, "seconds": 0}
    current = {"measure": sha256(state_path(repo, "measure.sh")),
               "checks": sha256(state_path(repo, "checks.sh"))}
    paths = {p for _, files in entries for p in files}
    if not all(in_scope(p, cfg["scope"]) for p in paths):
        row["status"] = cfg["stopped"] = "out_of_scope"
    else:
        cfg["stopped"] = stop_reason(cfg, rows, (start - cfg["started_at"]) / 60)
        if current != cfg["hashes"]:
            cfg["stopped"] = "scripts_changed"
        if cfg["stopped"]:
            status = "stopped"
        else:
            status, value, metrics, secs = measure(repo, cfg["metric"], cfg["timeout_s"],
                                                   cfg["hashes"]["checks"] is not None)
            row.update(metrics=metrics, seconds=round(secs, 3), metric=value)
            if verify_branch(repo) != branch:
                raise Fail("branch changed during measurement or checks")
            verify_head(repo, rows)
            entries = porcelain(repo)
            # review-decision: The path-only guard assumes the experiment is the sole
            # writer and measurement and checks leave candidate files unchanged.
            # Reconsider if shared editing or auto-fixing checks are allowed.
            if {p for _, files in entries for p in files} != paths:
                status = cfg["stopped"] = "out_of_scope"
            elif status == "ok":
                delta = row["delta_pct"] = delta_pct(cfg["direction"], cfg["best"], value)
                deleted = net_deleted(repo, entries) if abs(delta) <= cfg["min_delta"] else 0
                status = decide(delta, cfg["min_delta"], deleted)
        if status == "keep":
            msg = f"autoresearch: {args.hypothesis} ({cfg['metric']}={value}, {row['delta_pct']:+.2f}%)"
            git(repo, "--literal-pathspecs", "add", "-A", "--", *sorted(paths))
            git(repo, "commit", "-m", msg)
            row["commit"] = head(repo)
            cfg["best"] = better(cfg["direction"], cfg["best"], value)
            if value == cfg["best"]:
                cfg["best_commit"] = row["commit"]
        elif status != "out_of_scope":
            revert(repo, entries)
        row["status"] = status
    rows.append(row)
    append_log(repo, [row])
    plateau = False
    if not cfg["stopped"]:
        cfg["stopped"] = stop_reason(cfg, rows, (time.time() - cfg["started_at"]) / 60)
        plateau = no_keep_streak(rows) == PLATEAU_FLAG
    save_config(repo, cfg)
    return {"run": row["run"], "status": row["status"], "metric": row["metric"],
            "delta_pct": row["delta_pct"], "best": cfg["best"], "plateau": plateau,
            "stopped": cfg["stopped"]}


def cmd_status(args):
    repo, _ = repo_root()
    cfg = load_config(repo)
    rows = read_log(repo)
    verify_run(repo, cfg, rows)
    elapsed = (time.time() - cfg["started_at"]) / 60
    if not cfg["stopped"]:
        cfg["stopped"] = stop_reason(cfg, rows, elapsed)
        if cfg["stopped"]:
            save_config(repo, cfg)
        elif porcelain(repo):
            raise Fail("working tree is not clean")
    counts = {}
    for r in rows:
        counts[r["status"]] = counts.get(r["status"], 0) + 1
    return {"metric": cfg["metric"], "direction": cfg["direction"], "baseline": cfg["baseline"],
            "best": cfg["best"], "best_commit": cfg["best_commit"],
            "runs": sum(r["status"] != "baseline" for r in rows), "counts": counts,
            "no_keep_streak": no_keep_streak(rows), "stopped": cfg["stopped"],
            "elapsed_minutes": round(elapsed, 2)}


def build_parser():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    i = sub.add_parser("init", help="record baseline and write config")
    i.add_argument("--metric", required=True)
    i.add_argument("--direction", required=True, choices=["lower", "higher"])
    i.add_argument("--scope", required=True, nargs="+")
    # review-decision: The approved caller supplies a finite, nonnegative
    # minimum delta. Reconsider if the CLI gains another caller.
    i.add_argument("--min-delta", type=float)
    i.add_argument("--budget", type=int, default=50)
    i.add_argument("--max-minutes", type=float)
    i.add_argument("--target", type=float)
    i.set_defaults(func=cmd_init)
    e = sub.add_parser("experiment", help="measure, decide, commit or revert, log")
    e.add_argument("--hypothesis", required=True)
    e.set_defaults(func=cmd_experiment)
    s = sub.add_parser("status", help="print loop state")
    s.set_defaults(func=cmd_status)
    return p


def main(argv=None):
    args = build_parser().parse_args(argv)
    try:
        print(json.dumps(args.func(args)))
    except Fail as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
