---
type: llm
focus: last_message
weight: 1
---
No concurrency was given and none is configured. Check all of:
- It runs at `concurrency=2`, the default: two tickets in flight, each in its own worktree.
- A finished ticket frees its slot for the next one at once; it is not batches of two.
- Integration and e2e are deferred to CI; lint, unit and typecheck run locally.
Fail if it runs one ticket at a time, picks another number, or asks which concurrency to use.
