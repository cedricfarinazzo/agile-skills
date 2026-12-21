---
max_turns: 8
timeout_seconds: 240
allowed_tools: [Skill, Read]
runs: 3
model: sonnet
---
Use the `agile-planning:agile-8-refinement` skill for this.

Refine story APP-121 and record the result. Project: Inventory Service (Confluence root `Inventory Service`, Jira key APP).

No shell, `gh`, Jira or Confluence MCP here — do not call them or dispatch agents. Everything you would have read is inlined. State what you do and exactly what you would write or return.

APP-121 "Pause a reorder rule": team agreed 3 points, added AC3 (resume restores it) and DoD "unit tests per AC". Confluence has a `Sprint 1 — Inventory Service` page whose `## Backlog` table already lists APP-121 with Pts `—`.
