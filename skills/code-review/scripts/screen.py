"""Run screen.py -- COMMAND [ARG ...] and release both streams only after local checks.

Exit 125 means blocked or unable to screen. Other normal exits come from COMMAND.
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile


RULES = {
    "private key": re.compile(rb"-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----"),
    "provider token": re.compile(
        rb"(?:gh[pousr]_\w{36,}|github_pat_\w{40,}|(?:AKIA|ASIA)[A-Z0-9]{16}"
        rb"|sk-(?:proj-)?[\w-]{20,}|xox[baprs]-[\w-]{10,}|glpat-[\w-]{20,})"
    ),
    "credential assignment": re.compile(
        rb"""(?i)(?:api[_-]?key|password|passwd|secret|token)["']?\s*[:=]\s*"""
        rb"""(?!(["'])(?-i:<redacted>)\1)"""
        rb"""(?:["'][^"'\r\n]{8,}["']|[a-z0-9_./+!@%=-]{8,}(?=\s|$|[,;]))"""
    ),
    "bearer token": re.compile(rb"(?i)\bbearer\s+[\w./+=-]{12,}"),
}


def screen(stream, data, gitleaks):
    for number, line in enumerate(data.splitlines(), 1):
        for rule, pattern in RULES.items():
            if pattern.search(line):
                return f"{stream}:{number}: {rule}"

    if gitleaks and data:
        # Isolate the scanner from the reviewed checkout's config and ignore files.
        with tempfile.TemporaryDirectory() as directory:
            result = subprocess.run(
                [gitleaks, "stdin", "--redact", "--ignore-gitleaks-allow"],
                cwd=directory, env={}, input=data, capture_output=True,
            )
        if result.returncode:
            return f"{stream}: gitleaks blocked output (exit {result.returncode})"
    return None


def main(argv):
    if len(argv) < 2 or argv[0] != "--":
        print("Usage: screen.py -- COMMAND [ARG ...]", file=sys.stderr)
        return 125
    try:
        gitleaks = shutil.which("gitleaks")
        if gitleaks:
            gitleaks = os.path.abspath(gitleaks)
        result = subprocess.run(argv[1:], capture_output=True, stdin=subprocess.DEVNULL)
        for stream in ("stdout", "stderr"):
            blocked = screen(stream, getattr(result, stream), gitleaks)
            if blocked:
                print(blocked, file=sys.stderr)
                return 125
    except (OSError, ValueError):
        print("Review command or credential check failed", file=sys.stderr)
        return 125

    sys.stdout.buffer.write(result.stdout)
    sys.stderr.buffer.write(result.stderr)
    return result.returncode if result.returncode >= 0 else 128 - result.returncode


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
