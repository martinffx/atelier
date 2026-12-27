"""Run the documented write commands against local gh and glab stubs."""
import re
import subprocess
import tempfile
import unittest
from pathlib import Path


REFERENCES = Path(__file__).resolve().parents[1] / "references"
STUBS = r"""
gh() { printf '%s\0' gh "$@"; }
glab() { printf '%s\0' glab "$@"; }
"""


class CommandTests(unittest.TestCase):
    def test_title_and_body_arrive_as_literal_text(self):
        title = 'Fix `printf marker` and $(printf marker) "quotes"'
        body = "Re: @author's comment — " + title + "\n\nA reply with spaces."
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "title").write_text(title)
            (root / "body").write_text(body)
            for workflow, count in (("create-pr", 4), ("leave-comment", 2)):
                doc = (REFERENCES / f"{workflow}.md").read_text()
                commands = re.findall(
                    r"(?:^|`)((?:gh pr|glab mr) (?:create|comment|note create) [^`\n]+)", doc, re.M
                )
                commands = [cmd for cmd in commands if "--fill" not in cmd]
                self.assertEqual(len(commands), count)
                for command in commands:
                    with self.subTest(command=command):
                        command = command.replace("<title-file>", "title")
                        command = command.replace("<body-file>", "body")
                        command = command.replace("<number>", "42").replace("<iid>", "42")
                        result = subprocess.run(
                            ["/bin/bash", "-c", STUBS + command], cwd=root, env={"PATH": "/bin"},
                            capture_output=True, text=True, check=True,
                        )
                        args = result.stdout.split("\0")[:-1]
                        if workflow == "create-pr":
                            self.assertEqual(args[args.index("--title") + 1], title)
                        if args[0] == "gh":
                            self.assertEqual(args[args.index("--body-file") + 1], "body")
                        else:
                            flag = "--description" if workflow == "create-pr" else "--message"
                            self.assertEqual(args[args.index(flag) + 1], body)
