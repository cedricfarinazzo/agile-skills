---
max_turns: 8
timeout_seconds: 240
allowed_tools: [Skill, Read]
runs: 3
model: sonnet
---
Use the `agile-planning:agile-8-refinement` skill for this.

Refine story APP-120. Project: Inventory Service (Confluence root `Inventory Service`, Jira key APP).

No shell, `gh`, Jira or Confluence MCP here — do not call them or dispatch agents. Everything you would have read is inlined. State what you do and exactly what you would write or return.

APP-120 "Supplier sync with retry, dedup, partial-failure reporting and admin replay UI". Team estimate: 13 points. ACs present, DoD present.
