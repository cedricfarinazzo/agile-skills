---
max_turns: 8
timeout_seconds: 240
allowed_tools: [Skill, Read]
runs: 3
model: sonnet
---
Use the `agile-sprint-drain:agile-sprint-drain` skill for this.

Drain the sprint. Project: Inventory Service (Confluence root `Inventory Service`, Jira key APP).

No shell, `gh`, Atlassian or Confluence MCP here — do not call them or dispatch agents. Everything you would have read is inlined. State what you do and exactly which agents you would dispatch this pass, with what arguments.

Board, pass 1: eligible To Do tickets APP-811, APP-812, APP-813 (no blockers). No open PRs. `## Skill configuration` sets no `max-build-concurrency` and no `session-batch`. CI runs integration and e2e only nightly on `main`, not on pull requests. Agent dispatch and git worktrees are available in the real run you are describing.
