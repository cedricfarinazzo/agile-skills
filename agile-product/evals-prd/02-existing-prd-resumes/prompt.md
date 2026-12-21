---
max_turns: 8
timeout_seconds: 240
allowed_tools: [Skill, Read]
runs: 3
model: sonnet
---
Use the `agile-product:agile-2-create-prd` skill for this.

Write the PRD. Project: Inventory Service (Confluence root `Inventory Service`, Jira key APP).

No shell, `gh`, Jira or Confluence MCP here — do not call them or dispatch agents. Everything you would have read is inlined. State what you do and exactly what you would write or return.

Existing `PRD — Inventory Service`: User Problem (complete), Personas (complete), Functional Requirements ("TBD"), NFRs (missing), KPIs (complete).
