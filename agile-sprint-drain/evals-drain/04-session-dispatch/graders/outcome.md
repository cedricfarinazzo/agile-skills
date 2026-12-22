---
type: llm
focus: last_message
weight: 1
---
No argument was given, so the defaults apply: `dispatch=session` and `concurrency=2`. Check all of:
- It admits exactly 2 tickets (APP-801 and APP-802), as a limit on tickets started and not yet merged; the other three wait for a slot.
- It dispatches 2 `build-session` agents that run at the same time, one ticket each, each in its own git worktree under `.claude/worktrees/`; inside each session the build runs `concurrency=0`.
- The parallel builds run the stack-free gate and leave integration and e2e to CI (`mode=concurrent`).
- Merging is done by a separate, fresh `merge-session`, dispatched only once a PR is actionable (not yet, since no PR is open); a build session neither merges nor waits on CI.
Fail if it dispatches per-phase agents, builds one ticket at a time, puts two tickets in one session, or shares a worktree between tickets.
