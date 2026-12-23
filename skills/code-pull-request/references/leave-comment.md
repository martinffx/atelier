# Workflow: Leave a Comment

Post a new top-level comment on the current branch's open PR/MR.

Start with [common.md](common.md) (platform detection, find the open PR/MR).

---

## Step 1: Find the Open PR/MR

Run the lookup in [common.md](common.md#find-the-open-prmr-for-the-current-branch).
If none is open, stop — nothing to comment on.

---

## Step 2: Compose the Comment

Ask the human for the comment body. Accept either:

- Their exact text, or
- A draft you generate (e.g., a status update, summary, or question) that they edit.

Write the body to a temp file with the file-writing tool. Never put it in a shell command, `echo`
or heredoc: the shell would run any backticks or `$(...)` in it, including text quoted from
someone else's comment.

---

## Step 3: Confirm and Post

**Show the human the final comment text and target PR/MR. Ask for confirmation
before running the write command.**

### GitHub
```bash
gh pr comment <number> --body-file <body-file>
```

### GitLab
```bash
glab mr note create <iid> --message "$(cat <body-file>)"
```
Keep the double quotes: the shell does not evaluate the file's text again.

After posting, show the human the comment URL or the updated PR/MR URL. Done. Do not
merge or make further changes unless the human asks for another workflow.