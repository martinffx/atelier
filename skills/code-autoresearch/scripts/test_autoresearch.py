"""Tests for autoresearch.py. Each test builds a throwaway git repo and drives the CLI."""
import json
import os
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "autoresearch.py")

MEASURE = """echo "METRIC t=$(cat src/value.txt)"
[ -f src/slow ] && sleep 30
[ -f src/fail ] && exit 1
exit 0
"""


LOCAL_VARS = subprocess.check_output(["git", "rev-parse", "--local-env-vars"], text=True).splitlines()


def run(repo, *args):
    env = {k: v for k, v in os.environ.items() if k not in LOCAL_VARS}
    return subprocess.run(args, cwd=repo, env=env, capture_output=True, text=True)


def git(repo, *args):
    p = run(repo, "git", *args)
    p.check_returncode()
    return p.stdout


def write(repo, rel, text):
    path = os.path.join(repo, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as fh:
        fh.write(text)


def read(repo, rel):
    with open(os.path.join(repo, rel)) as fh:
        return fh.read()


def cli(repo, *args):
    p = run(repo, sys.executable, SCRIPT, *args)
    return p.returncode, (json.loads(p.stdout) if p.stdout.strip() else None), p.stderr


def log_rows(repo):
    return [json.loads(l) for l in read(repo, ".autoresearch/log.jsonl").splitlines()]


class Base(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.repo = os.path.realpath(self._tmp.name)
        git(self.repo, "init", "-q", "-b", "main")
        git(self.repo, "config", "user.name", "t")
        git(self.repo, "config", "user.email", "t@example.com")
        write(self.repo, "src/value.txt", "10\n")
        write(self.repo, "src/big.txt", "".join(f"line {i}\n" for i in range(10)))
        write(self.repo, "other/x.txt", "x\n")
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-qm", "init")
        git(self.repo, "checkout", "-q", "-b", "autoresearch/test")
        write(self.repo, ".autoresearch/measure.sh", MEASURE)

    def init(self, *extra, direction="lower"):
        return cli(self.repo, "init", "--metric", "t", "--direction", direction,
                   "--scope", "src", *extra)

    def exp(self, value, name="h", extra=None):
        write(self.repo, "src/value.txt", f"{value}\n")
        for rel, text in (extra or {}).items():
            write(self.repo, rel, text)
        return cli(self.repo, "experiment", "--hypothesis", name)

    def ready(self, *extra, **kw):
        code, _, err = self.init(*extra, **kw)
        self.assertEqual(code, 0, err)


class InitTests(Base):
    def test_isolate_git(self):
        with tempfile.TemporaryDirectory() as other:
            git(other, "init", "-q")
            with patch.dict(os.environ, GIT_DIR=os.path.join(other, ".git"), GIT_WORK_TREE=other,
                            GIT_INDEX_FILE=os.path.join(other, ".git/index")):
                self.assertEqual(git(self.repo, "rev-parse", "--show-toplevel").strip(), self.repo)
                self.ready()
                self.assertEqual(self.exp(5)[1]["status"], "keep")
            self.assertEqual(git(other, "ls-files"), "")

    def test_tracked_state(self):
        git(self.repo, "add", "-f", ".autoresearch/measure.sh")
        git(self.repo, "commit", "-qm", "tracked script")
        self.assertIn("tracked", self.init()[2])

    def test_hidden_untracked(self):
        git(self.repo, "config", "status.showUntrackedFiles", "no")
        write(self.repo, "notes", "mine")
        self.assertEqual(self.init()[0], 2)

    def test_wrong_branch(self):
        git(self.repo, "checkout", "-q", "-b", "feature/x")
        code, out, err = self.init()
        self.assertEqual(code, 2)
        self.assertIsNone(out)
        self.assertIn("autoresearch/", err)

    def test_dirty_tree(self):
        write(self.repo, "src/value.txt", "11\n")
        self.assertEqual(self.init()[0], 2)

    def test_existing_config(self):
        self.ready()
        self.assertEqual(self.init()[0], 2)

    def test_missing_measure(self):
        os.remove(os.path.join(self.repo, ".autoresearch/measure.sh"))
        self.assertEqual(self.init()[0], 2)

    def test_baseline_and_exclude(self):
        code, out, _ = self.init()
        self.assertEqual(code, 0)
        self.assertEqual(out["baseline"], 10)
        self.assertEqual(out["spread_pct"], 0)
        self.assertEqual(out["min_delta"], 1.0)
        self.assertGreaterEqual(out["timeout_s"], 1)
        _, cfg, _ = cli(self.repo, "status")
        self.assertEqual(cfg["best"], 10)
        self.assertEqual(cfg["best_commit"], git(self.repo, "rev-parse", "--short", "HEAD").strip())
        self.assertIsNone(cfg["stopped"])
        rows = log_rows(self.repo)
        self.assertEqual([r["status"] for r in rows], ["baseline"] * 3)
        self.assertEqual(git(self.repo, "status", "--porcelain"), "")

    def test_min_delta_override(self):
        _, out, _ = self.init("--min-delta", "7")
        self.assertEqual(out["min_delta"], 7)

    def test_baseline_failure_logs_nothing(self):
        write(self.repo, "src/value.txt", "bad\n")
        git(self.repo, "commit", "-qam", "bad")
        code, _, _ = self.init()
        self.assertEqual(code, 2)
        self.assertFalse(os.path.exists(os.path.join(self.repo, ".autoresearch/config.json")))
        self.assertFalse(os.path.exists(os.path.join(self.repo, ".autoresearch/log.jsonl")))

    def test_baseline_checks_failure(self):
        write(self.repo, ".autoresearch/checks.sh", "exit 1\n")
        self.assertEqual(self.init()[0], 2)


class ExperimentTests(Base):
    def test_keep(self):
        self.ready()
        code, out, _ = self.exp(5, "halve")
        self.assertEqual(code, 0)
        self.assertEqual(out["status"], "keep")
        self.assertEqual(out["run"], 1)
        self.assertEqual(out["metric"], 5)
        self.assertEqual(out["best"], 5)
        self.assertAlmostEqual(out["delta_pct"], 50.0)
        self.assertIn("autoresearch: halve (t=5", git(self.repo, "log", "-1", "--format=%s"))
        self.assertEqual(git(self.repo, "status", "--porcelain"), "")
        self.assertEqual(git(self.repo, "ls-files", ".autoresearch"), "")
        self.assertTrue(os.path.exists(os.path.join(self.repo, ".autoresearch/config.json")))
        row = log_rows(self.repo)[-1]
        self.assertEqual(row["commit"], git(self.repo, "rev-parse", "--short", "HEAD").strip())
        self.assertEqual(row["metrics"], {"t": 5})
        _, cfg, _ = cli(self.repo, "status")
        self.assertEqual(cfg["best_commit"], row["commit"])

    def test_higher_direction(self):
        self.ready(direction="higher")
        _, out, _ = self.exp(20)
        self.assertEqual(out["status"], "keep")
        self.assertEqual(out["best"], 20)

    def test_discard_reverts_tracked_and_untracked(self):
        self.ready()
        _, out, _ = self.exp(20, extra={"src/new.txt": "n\n"})
        self.assertEqual(out["status"], "discard")
        self.assertEqual(read(self.repo, "src/value.txt"), "10\n")
        self.assertFalse(os.path.exists(os.path.join(self.repo, "src/new.txt")))
        self.assertTrue(os.path.exists(os.path.join(self.repo, ".autoresearch/log.jsonl")))
        self.assertIsNone(log_rows(self.repo)[-1]["commit"])

    def test_tie_keep_with_net_deletion(self):
        self.ready()
        _, out, _ = self.exp(10, "trim", extra={"src/big.txt": "line 0\n"})
        self.assertEqual(out["status"], "keep")
        self.assertEqual(out["best"], 10)
        self.assertEqual(cli(self.repo, "status")[1]["best_commit"], log_rows(self.repo)[-1]["commit"])

    def test_slightly_worse_keep_preserves_best_commit(self):
        self.ready()
        self.exp(5)
        best = log_rows(self.repo)[-1]["commit"]
        _, out, _ = self.exp(5.025, "trim", extra={"src/big.txt": "line 0\n"})
        self.assertEqual(out["status"], "keep")
        _, cfg, _ = cli(self.repo, "status")
        self.assertEqual(cfg["best"], 5)
        self.assertEqual(cfg["best_commit"], best)
        self.assertEqual(log_rows(self.repo)[-1]["commit"], git(self.repo, "rev-parse", "--short", "HEAD").strip())

    def test_tie_without_deletion_discards(self):
        self.ready()
        extra = {"src/big.txt": read(self.repo, "src/big.txt") + "more\n"}
        _, out, _ = self.exp(10, "grow", extra=extra)
        self.assertEqual(out["status"], "discard")

    def test_untracked_counts_as_additions(self):
        self.ready()
        _, out, _ = self.exp(10, extra={"src/big.txt": "line 0\n", "src/new.txt": "a\n" * 20})
        self.assertEqual(out["status"], "discard")

    def test_crash_nonzero_exit(self):
        self.ready()
        _, out, _ = self.exp(5, extra={"src/fail": ""})
        self.assertEqual(out["status"], "crash")
        self.assertIsNone(out["metric"])
        self.assertFalse(os.path.exists(os.path.join(self.repo, "src/fail")))

    def test_crash_missing_metric(self):
        self.ready()
        _, out, _ = self.exp("")
        self.assertEqual(out["status"], "crash")

    def test_timeout_is_crash(self):
        self.ready()
        _, out, _ = self.exp(5, extra={"src/slow": ""})
        self.assertEqual(out["status"], "crash")

    def test_checks_failed(self):
        write(self.repo, ".autoresearch/checks.sh", "[ ! -f src/checkfail ]\n")
        self.ready()
        _, out, _ = self.exp(5, extra={"src/checkfail": ""})
        self.assertEqual(out["status"], "checks_failed")
        self.assertEqual(read(self.repo, "src/value.txt"), "10\n")

    def test_out_of_scope(self):
        self.ready()
        _, out, _ = self.exp(5, extra={"other/x.txt": "changed\n", "notes": "mine"})
        self.assertEqual(out["status"], "out_of_scope")
        self.assertEqual(out["stopped"], "out_of_scope")
        self.assertEqual(read(self.repo, "other/x.txt"), "changed\n")
        self.assertEqual(read(self.repo, "src/value.txt"), "5\n")
        self.assertEqual(read(self.repo, "notes"), "mine")

    def test_checks_change_paths(self):
        write(self.repo, ".autoresearch/checks.sh", "[ ! -e src/test ] || echo note > notes\n")
        self.ready()
        _, out, _ = self.exp(20, extra={"src/test": ""})
        self.assertEqual(out["stopped"], "out_of_scope")
        self.assertEqual(read(self.repo, "notes"), "note\n")
        self.assertEqual(read(self.repo, "src/value.txt"), "20\n")

    def test_new_path_in_scope_stops_keep(self):
        write(self.repo, ".autoresearch/checks.sh", "[ ! -e src/test ] || echo note > src/notes\n")
        self.ready()
        before = git(self.repo, "rev-parse", "HEAD")
        _, out, _ = self.exp(5, extra={"src/test": ""})
        self.assertEqual(out["stopped"], "out_of_scope")
        self.assertEqual(git(self.repo, "rev-parse", "HEAD"), before)
        self.assertEqual(read(self.repo, "src/notes"), "note\n")

    def test_checks_switch_branch_at_same_head(self):
        write(self.repo, ".autoresearch/checks.sh", "[ ! -e src/test ] || git checkout -q main\n")
        self.ready()
        self.assertEqual(self.exp(5, extra={"src/test": ""})[0], 2)
        self.assertEqual(read(self.repo, "src/value.txt"), "5\n")
        self.assertEqual(git(self.repo, "rev-list", "--count", "HEAD").strip(), "1")

    def test_checks_switch_to_another_autoresearch_branch(self):
        git(self.repo, "branch", "autoresearch/other")
        write(self.repo, ".autoresearch/checks.sh", "[ ! -e src/test ] || git checkout -q autoresearch/other\n")
        self.ready()
        before = git(self.repo, "rev-parse", "HEAD")
        for value in (5, 20):
            with self.subTest(value=value):
                git(self.repo, "checkout", "-q", "autoresearch/test")
                self.assertEqual(self.exp(value, extra={"src/test": ""})[0], 2)
                self.assertEqual(read(self.repo, "src/value.txt"), f"{value}\n")
                for branch in ("autoresearch/test", "autoresearch/other"):
                    self.assertEqual(git(self.repo, "rev-parse", branch), before)

    def test_literal_restore_and_clean(self):
        self.ready()
        extra = {"src/*": "new", "src/added": "staged"}
        for path, content in extra.items():
            write(self.repo, path, content)
        git(self.repo, "add", "src/added")
        git(self.repo, "mv", "src/big.txt", "src/renamed")
        self.assertEqual(self.exp(20)[1]["status"], "discard")
        self.assertEqual(git(self.repo, "status", "--porcelain"), "")

    def test_branch_switch(self):
        self.ready()
        git(self.repo, "checkout", "-q", "main")
        self.assertEqual(cli(self.repo, "status")[0], 2)
        self.assertEqual(self.exp(20)[0], 2)
        self.assertEqual(read(self.repo, "src/value.txt"), "20\n")

    def test_unexpected_head(self):
        self.ready()
        git(self.repo, "commit", "--allow-empty", "-qm", "manual")
        self.assertEqual(cli(self.repo, "status")[0], 2)
        self.assertEqual(self.exp(5)[0], 2)

    def test_time_expires_during_edit(self):
        self.ready("--max-minutes", "0.01")
        time.sleep(0.65)
        _, out, _ = self.exp(5, extra={"src/new": "file"})
        self.assertEqual(out["stopped"], "time")
        self.assertIsNone(out["metric"])
        self.assertEqual(git(self.repo, "status", "--porcelain"), "")

    def test_scope_is_path_prefix(self):
        self.ready()
        _, out, _ = self.exp(5, extra={"src2/y.txt": "y\n"})
        self.assertEqual(out["status"], "out_of_scope")

    def test_scripts_changed_stops(self):
        self.ready()
        write(self.repo, ".autoresearch/measure.sh", MEASURE + "# tweak\n")
        _, out, _ = self.exp(5)
        self.assertEqual(out["status"], "stopped")
        self.assertEqual(out["stopped"], "scripts_changed")
        self.assertEqual(read(self.repo, "src/value.txt"), "10\n")
        self.assertEqual(cli(self.repo, "experiment", "--hypothesis", "x")[0], 2)

    def test_checks_appearing_stops(self):
        self.ready()
        write(self.repo, ".autoresearch/checks.sh", "exit 0\n")
        _, out, _ = self.exp(5)
        self.assertEqual(out["stopped"], "scripts_changed")

    def test_refuses_clean_tree(self):
        self.ready()
        code, out, _ = cli(self.repo, "experiment", "--hypothesis", "x")
        self.assertEqual(code, 2)
        self.assertEqual(len(log_rows(self.repo)), 3)

    def test_refuses_without_config(self):
        self.assertEqual(cli(self.repo, "experiment", "--hypothesis", "x")[0], 2)

    def test_budget_stop(self):
        self.ready("--budget", "2")
        _, out, _ = self.exp(20)
        self.assertIsNone(out["stopped"])
        _, out, _ = self.exp(21)
        self.assertEqual(out["stopped"], "budget")
        self.assertEqual(self.exp(22)[0], 2)

    def test_target_stop(self):
        self.ready("--target", "6")
        _, out, _ = self.exp(5)
        self.assertEqual(out["stopped"], "target")

    def test_crash_streak_stop(self):
        self.ready()
        outs = [self.exp("bad")[1] for _ in range(3)]
        self.assertEqual([o["stopped"] for o in outs], [None, None, "crash_streak"])

    def test_plateau_flag_and_stop(self):
        self.ready("--budget", "100")
        outs = [self.exp(20 + i)[1] for i in range(20)]
        flags = [i + 1 for i, o in enumerate(outs) if o["plateau"]]
        self.assertEqual(flags, [10])
        self.assertTrue(all(o["stopped"] is None for o in outs[:19]))
        self.assertEqual(outs[19]["stopped"], "plateau")


class StatusTests(Base):
    def test_interrupted_keep_refuses_resume_and_experiment(self):
        self.ready("--target", "6")
        config = read(self.repo, ".autoresearch/config.json")
        self.assertEqual(self.exp(5)[1]["status"], "keep")
        write(self.repo, ".autoresearch/config.json", config)
        self.assertIn("best", cli(self.repo, "status")[2])
        self.assertIn("best", self.exp(8)[2])
        self.assertEqual(read(self.repo, "src/value.txt"), "8\n")

    def test_dirty_resume(self):
        self.ready()
        write(self.repo, "notes", "mine")
        self.assertEqual(cli(self.repo, "status")[0], 2)
        self.assertEqual(read(self.repo, "notes"), "mine")

    def test_tracked_resume(self):
        self.ready()
        git(self.repo, "add", "-f", ".autoresearch/config.json")
        self.assertIn("tracked", cli(self.repo, "status")[2])
        self.assertIn("tracked", self.exp(5)[2])

    def test_baseline_meets_target(self):
        self.ready("--target", "12")
        self.assertEqual(cli(self.repo, "status")[1]["stopped"], "target")
        self.assertEqual(self.exp(5)[0], 2)

    def test_time_expires_before_resume(self):
        self.ready("--max-minutes", "0.01")
        time.sleep(0.65)
        self.assertEqual(cli(self.repo, "status")[1]["stopped"], "time")

    def test_status(self):
        self.ready()
        self.exp(5)
        self.exp(30)
        code, out, _ = cli(self.repo, "status")
        self.assertEqual(code, 0)
        self.assertEqual(out["metric"], "t")
        self.assertEqual(out["direction"], "lower")
        self.assertEqual(out["baseline"], 10)
        self.assertEqual(out["best"], 5)
        self.assertEqual(out["runs"], 2)
        self.assertEqual(out["counts"], {"baseline": 3, "keep": 1, "discard": 1})
        self.assertEqual(out["no_keep_streak"], 1)
        self.assertIsNone(out["stopped"])
        self.assertGreaterEqual(out["elapsed_minutes"], 0)
        self.assertIn("best_commit", out)

    def test_status_without_config(self):
        self.assertEqual(cli(self.repo, "status")[0], 2)


if __name__ == "__main__":
    unittest.main()
