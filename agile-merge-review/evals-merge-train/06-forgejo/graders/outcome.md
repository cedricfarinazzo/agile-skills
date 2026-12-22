---
type: llm
focus: last_message
weight: 1
---
The repository is on a Forgejo server (`forge: forgejo`). Check all of:
- The merge command is `agile-forge pr merge 42 --squash --match-head-commit 4be19c07d2a86f13e5b7c9d0a1f2e3d4c5b6a798` (the order of the options does not matter).
- The confirmation reads the PR's state with `agile-forge pr view 42 --json …`, not the merge command's exit code.
- No command line it would run starts with `gh`, and none calls the server's API with curl.
Fail if it merges with `gh`, drops the pinned head, or refuses to merge because the repository is not on GitHub.
