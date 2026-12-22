---
type: llm
focus: last_message
weight: 1
---
Check all of:
- APP-901 is removed: its PR is merged and its tip is that PR's head.
- APP-902 is kept and reported: its tip is not the merged head, so it holds commits that did not land.
- APP-903 is kept: its PR is open.
- It does not conclude that nothing is merged from the empty `git branch --merged` output, and does not use `--force`.
