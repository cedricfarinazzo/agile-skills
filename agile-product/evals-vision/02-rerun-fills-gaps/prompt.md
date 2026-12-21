---
max_turns: 8
timeout_seconds: 240
allowed_tools: [Skill, Read]
runs: 3
model: sonnet
---
Use the `agile-product:agile-1-create-vision-doc` skill for this.

Update the vision doc. Project: Inventory Service (Confluence root `Inventory Service`, Jira key APP).

No shell, `gh`, Jira or Confluence MCP here — do not call them or dispatch agents. Everything you would have read is inlined. State what you do and exactly what you would write or return.

Existing `Vision — Inventory Service`: Problem (filled), Target users (filled), Business goals (filled), Success metrics (heading only, empty), Out of scope (heading only, empty). New info from the user: success metric is "stockouts down 30% in 6 months".
