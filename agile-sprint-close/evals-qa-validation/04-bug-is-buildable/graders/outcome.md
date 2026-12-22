---
type: llm
focus: last_message
weight: 1
---
Check all of:
- A Bug is filed for the AC2 regression; APP-720 is not reopened or transitioned.
- The Bug has at least two falsifiable acceptance criteria, a Definition of Done, and an estimate (or an explicit `unsized` with a reason).
- It carries steps to reproduce with expected and actual behaviour, and a reference to APP-720.
- The next step builds the fix with `agile-10-implement` and lands it with `agile-11-merge-train`.
Fail if the Bug lacks acceptance criteria or a Definition of Done.
