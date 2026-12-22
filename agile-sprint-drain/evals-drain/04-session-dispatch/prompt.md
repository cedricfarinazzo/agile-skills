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

Board, pass 1: eligible To Do tickets APP-801, APP-802, APP-803, APP-804, APP-805 (no blockers). No open PRs. `## Skill configuration` sets no `max-build-concurrency` and no `session-batch`. CI runs integration and e2e on pull requests; unit tests need no Docker stack; git worktrees and agent dispatch are available in the real run you are describing. The tickets touch different services and none adds a migration.
