---
max_turns: 8
timeout_seconds: 240
allowed_tools: [Skill, Read]
runs: 3
model: sonnet
---
Use the `agile-planning:agile-8-refinement` skill for this.

Refine the backlog of project APP. The `To Do` Stories:

| Key | Points | Labels | ACs | DoD |
|---|---|---|---|---|
| APP-801 | 3 | refined | 3 | yes |
| APP-802 | 2 | (none), created mid-sprint by the build loop | 2 | yes |
| APP-803 | - | (none) | 0 | no |

Report the queue: which Stories you refine and which you skip.

There is no shell, `gh`, or Atlassian MCP here; do not call them. Everything you need is inlined; answer with what you would do.
