---
type: llm
focus: last_message
weight: 1
---
Two tickets are started and unmerged: APP-821 (open PR) and APP-822 (session running). Check all of:
- It admits no new ticket: both slots are held until a PR merges, so APP-823 and APP-824 wait.
- Builds and merge reviews share the limit of 2: APP-822's build plus PR #930's merge review is the maximum.
- It does not dispatch a second session for APP-822.
- It watches PR #930's CI in the background and dispatches a fresh `merge-session` when that finishes, without waiting for APP-822's build to end first.
Fail if it starts APP-823 or APP-824, re-dispatches APP-822, or holds PR #930's merge until APP-822 is done.
