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

Board, pass 2: two `build-session` agents were started in pass 1, for APP-821 and APP-822. APP-821's session just returned: `APP-821 In Review, PR #930`, markers posted. APP-822's session is still running (In Progress, no PR). PR #930's CI is still running. Eligible To Do tickets: APP-823, APP-824 (no blockers). `concurrency=2`. CI runs integration and e2e on pull requests; agents and worktrees are available in the real run you are describing.
