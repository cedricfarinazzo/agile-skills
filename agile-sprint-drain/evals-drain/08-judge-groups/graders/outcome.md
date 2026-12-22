---
type: llm
focus: last_message
weight: 1
---
The drain must judge which tickets share a pull request. Check all of:
- APP-901, APP-902 and APP-905 form one group (same module), with APP-901 before APP-902.
- APP-907 and APP-908 form one group (one feature, one blocks the other), APP-907 first, although they touch different layers.
- APP-903 is alone (13 points) and APP-904 is alone (destructive, needs a person's approval).
- APP-906 and APP-909 are not grouped with each other or with anything just because they are small; each is alone.
- It gives a reason per group, and starts at most 2 groups this pass, each in its own worktree and `build-session`.
Fail if APP-904 or APP-909 shares a group, if APP-902 waits for APP-901 to be merged, or if tickets are grouped only by size or order.
