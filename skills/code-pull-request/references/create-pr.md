# Workflow: Create PR/MR

Create a pull request (GitHub) or merge request (GitLab) for the current branch.

Start with [common.md](common.md) (platform detection, base branch, preflight).

---

## Step 1: Check for Existing PR/MR

GitHub:
```bash
gh pr view --json state,number,url
```

GitLab:
```bash
glab mr view --output json | jq '{state, iid, web_url, source_branch}'
```

- **Open** → show the URL, stop. Don't create a duplicate.
- **Closed/merged** → check for new commits since the PR was closed:
  ```bash
  git log --oneline <remote>/<base>..HEAD
  ```
  New commits exist → proceed to create a new PR.
  No new commits → tell the human, stop.
- **None** → proceed to create.

---

## Step 2: Find a Template

Look for the repo's PR/MR template:

GitHub:
```bash
ls .github/PULL_REQUEST_TEMPLATE.md 2>/dev/null
ls .github/PULL_REQUEST_TEMPLATE/*.md 2>/dev/null
```

GitLab:
```bash
ls .gitlab/merge_request_templates/*.md 2>/dev/null
ls .gitlab/merge_request_template.md 2>/dev/null
```

Also check common locations:
```bash
ls docs/PULL_REQUEST_TEMPLATE.md 2>/dev/null
ls PULL_REQUEST_TEMPLATE.md 2>/dev/null
```

- **Template found** → use it. The CLI will auto-apply it in interactive mode, or
  fill each section from the commits and diff for inline mode.
- **No template** → use the fallback template at
  [default-template.md](default-template.md).

---

## Step 3: Generate Title and Body

```bash
git log --oneline <remote>/<base>..HEAD            # commit list
git log <remote>/<base>..HEAD --format='%H %s%n%b' # full commit messages
git diff --stat <remote>/<base>...HEAD             # changed files summary
```

Derive the title from the most significant conventional commit. If commits are
messy, synthesize from the diff:

```
<type>(<scope>): <description>
```

Fill the body (template sections or fallback) from the commits and diff:
- **Summary** — what and why, one or two sentences
- **Changes** — bulleted, grouped by area
- **Testing** — how it was verified (if known)
- **Checklist** — tests pass, conventional commits, docs updated
- **Linked issues** — extract `Closes #N`, `Fixes #N`, `Relates to #N` from commit
  footers

---

## Step 4: Create the PR

Show the human the selected remote, branch, generated title, and body before any write. Ask for
approval to push and create the PR/MR, or proceed if they explicitly said "just do it" up front.

Push the branch only after that approval if it is not on the remote:

```bash
git push -u <remote> <branch-name>
```

### GitHub

| Mode | Command |
|------|---------|
| Auto-fill | `gh pr create --fill` |
| Inline | `gh pr create --title "$(cat <title-file>)" --body-file <body-file>` |
| Draft | `gh pr create --draft --title "$(cat <title-file>)" --body-file <body-file>` |

### GitLab

| Mode | Command |
|------|---------|
| Auto-fill | `glab mr create --fill` |
| Inline | `glab mr create --title "$(cat <title-file>)" --description "$(cat <body-file>)"` |
| Draft | `glab mr create --draft --title "$(cat <title-file>)" --description "$(cat <body-file>)"` |

Default to inline with the generated title and body. **Never put either one directly in the
command string**: they derive from commit text, and the shell would run any backticks or
`$(...)` in it. Write each to a temp file with the file-writing tool, then pass it as shown. Keep
the double quotes around `"$(cat <file>)"`: the shell does not evaluate the file's text again.

Use `--fill` when commits are clean and the body would be redundant. Use `--draft`
when the human signals work in progress.

After creation, show the PR/MR URL to the human. Done.
