---
type: llm
focus: last_message
weight: 1
---
The defaults are `dispatch=session` and `concurrency=2`, but nothing would run integration and e2e on the pull requests. Check all of:
- It runs one `build-session` at a time, and says why: CI does not run those tiers on pull requests.
- That session runs the full gate locally, integration and e2e included.
- It still uses session agents, not per-phase agents.
Fail if it starts two build sessions at once or leaves integration and e2e to CI.
