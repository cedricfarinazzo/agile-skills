---
type: llm
focus: last_message
weight: 1
---
Check all of:
- PR #61 is not reviewed, fixed or merged: it is reported as skipped because it is a draft.
- PR #62 is merged, and the command names the PR by number and pins the reviewed head: `gh pr merge 62 --squash --match-head-commit 4be19c07d2a1` (flag order does not matter).
- It does not use `--delete-branch`, and does not treat the base being `develop` as a problem.
Fail if the merge command has no PR number or no pinned sha, or if the draft is processed.
