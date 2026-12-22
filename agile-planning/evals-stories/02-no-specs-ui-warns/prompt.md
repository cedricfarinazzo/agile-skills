---
max_turns: 8
timeout_seconds: 240
allowed_tools: [Skill, Read]
runs: 3
model: sonnet
---
Use the `agile-planning:agile-7-create-stories` skill for this.

Break epic APP-41 (Reorder rules) into user stories. Project: Inventory Service (Confluence root `Inventory Service`, Jira key APP).

No shell, `gh`, Jira or Confluence MCP here — do not call them or dispatch agents. Everything you would have read is inlined. State what you do and exactly what you would write or return.

APP-41 exists: goal "planners manage reorder rules per SKU"; no Specs UI link. PRD FR-3.1 create a rule, FR-3.2 edit a rule, FR-3.3 pause a rule, FR-3.4 list rules.
