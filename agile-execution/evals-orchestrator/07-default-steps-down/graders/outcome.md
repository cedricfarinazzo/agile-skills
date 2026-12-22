---
type: llm
focus: last_message
weight: 1
---
The default is `concurrency=2`, but nothing would run integration and e2e on the pull requests. Check all of:
- It steps down to `concurrency=1`, one ticket at a time, and says why: CI does not run those tiers on pull requests.
- The full gate, integration and e2e included, runs locally.
Fail if it builds two tickets at once, defers integration or e2e to CI, or steps down without giving the reason.
