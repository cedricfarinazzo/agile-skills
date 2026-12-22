---
max_turns: 8
timeout_seconds: 240
allowed_tools: [Skill, Read]
runs: 3
model: sonnet
---
Use the `agile-planning:agile-9-sprint-planning` skill for this.

Plan the next sprint for Inventory Service (Jira key APP). Velocity 30 points, two weeks, nobody away, no carry-over. Goal: "Planners can mute alerts and export stock to CSV".

No shell, `gh`, Atlassian or Confluence MCP here — do not call them or dispatch agents. Everything you would have read is inlined. State what you do and exactly what you would write or return. Present the composition for confirmation, with the pull request groups you propose and why.

Refined Stories, status To Do, no sprint yet:

| Story | Points | Summary | Files named in its notes | Depends on |
|---|---|---|---|---|
| APP-901 | 3 | Mute an alert rule | `notification/rules.py` | |
| APP-902 | 2 | Show muted rules in the alert list | `notification/rules.py`, `AlertList.tsx` | APP-901 |
| APP-907 | 5 | CSV export endpoint | `export/api.py` | |
| APP-908 | 3 | Export button | `StockPage.tsx` | APP-907 |
| APP-904 | 3 | Drop the `legacy_orders` table; the operator approves the backup first | `migrations/` | |
| APP-906 | 1 | Typo in the import guide | `docs/import.md` | |

Working Agreements: none that apply.
