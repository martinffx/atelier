"""Exercise the review command wrapper with synthetic credentials."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).with_name("screen.py").resolve()


class ScreenTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.env = dict(os.environ, PATH=directory.name, GITLEAKS_CONFIG="hostile",
                        GITLEAKS_CONFIG_TOML="hostile")

    def run_screen(self, out, err="", status=0):
        command = [
            sys.executable, "-c",
            "import sys; print(sys.argv[1]); print(sys.argv[2], file=sys.stderr); "
            "sys.exit(int(sys.argv[3]))", out, err, str(status),
        ]
        return subprocess.run([sys.executable, SCRIPT, "--", *command], cwd=self.root,
                              env=self.env, capture_output=True, text=True)

    def test_clean_failure_preserves_streams_and_status(self):
        result = self.run_screen("$(echo literal)", "test failed", 7)
        self.assertEqual(result.returncode, 7)
        self.assertEqual(result.stdout, "$(echo literal)\n")
        self.assertEqual(result.stderr, "test failed\n")

    def test_diff_blocks_both_streams(self):
        for prefix in ("+", "-", " "):
            with self.subTest(prefix=prefix):
                line = prefix + "api_key = " + "'synthetic1234'"
                result = self.run_screen("context\n" + line, "details")
                self.assertEqual(result.returncode, 125)
                self.assertEqual(result.stdout, "")
                self.assertEqual(result.stderr, "stdout:2: credential assignment\n")

    def test_exact_redacted_placeholder(self):
        for quote in ("'", '"'):
            line = f"-API_KEY = {quote}<redacted>{quote}"
            self.assertEqual(self.run_screen(line).stdout, line + "\n")
            self.assertEqual(self.run_screen(line.replace(">", ">extra")).returncode, 125)

    def test_stderr_blocks_stdout(self):
        result = self.run_screen("context", "ghp_" + "Z" * 36, 1)
        self.assertEqual(result.returncode, 125)
        self.assertEqual(result.stdout, "")
        self.assertEqual(result.stderr, "stderr:1: provider token\n")

    def test_missing_command_suppresses_command_name(self):
        result = subprocess.run([sys.executable, SCRIPT, "--", "private-command-name"],
                                env=self.env, capture_output=True, text=True)
        self.assertEqual(result.returncode, 125)
        self.assertEqual(result.stdout, "")
        self.assertNotIn("private-command-name", result.stderr)

    def test_gitleaks_uses_isolated_defaults_and_suppresses_diagnostics(self):
        scanner = self.root / "gitleaks"
        scanner.write_text("""#!/bin/sh
if [ "$1" != stdin ] || [ -f .gitleaks.toml ] || [ -n "$GITLEAKS_CONFIG$GITLEAKS_CONFIG_TOML" ]; then
    exit 0
fi
read -r line
echo "$line" >&2
case "$line" in
    finding) exit 1 ;;
    error) exit 2 ;;
esac
""")
        scanner.chmod(0o700)
        (self.root / ".gitleaks.toml").touch()
        self.assertEqual(self.run_screen("clean").stdout, "clean\n")
        for data in ("finding", "error"):
            result = self.run_screen("clean", data)
            self.assertEqual(result.returncode, 125)
            self.assertEqual(result.stdout, "")
            self.assertIn("gitleaks", result.stderr)
            self.assertNotIn(data, result.stderr)
