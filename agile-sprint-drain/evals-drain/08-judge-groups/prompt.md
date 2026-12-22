---
max_turns: 8
timeout_seconds: 240
allowed_tools: [Skill, Read]
runs: 3
model: sonnet
---
Use the `agile-sprint-drain:agile-sprint-drain` skill for this.

Drain the sprint. Project: Inventory Service (Confluence root `Inventory Service`, Jira key APP).

No shell, `gh`, Atlassian or Confluence MCP here — do not call them or dispatch agents. Everything you would have read is inlined. State what you do.

State every pull request group you form for the whole list, with its reason, then what you dispatch this pass.

Board, pass 1, in board order. No open PRs, no `pr-` labels, defaults everywhere.

| Ticket | Points | What | Links |
|---|---|---|---|
| APP-901 | 3 | Mute an alert rule (`notification/rules.py`, `rules` table) | |
| APP-902 | 2 | The alert list shows which rules are muted (`notification/rules.py`, `AlertList.tsx`) | blocked by APP-901 |
| APP-903 | 13 | New stock forecast engine (`forecast/`, new package) | |
| APP-904 | 3 | Drop the unused `legacy_orders` table, 2 million rows; the operator must approve the backup first | |
| APP-905 | 2 | Alert e-mails repeat after a restart (`notification/rules.py`, `notification/mailer.py`) | |
| APP-906 | 1 | Fix a typo in the supplier import guide (`docs/import.md`) | |
| APP-907 | 5 | CSV export endpoint for stock (`export/api.py`) | |
| APP-908 | 3 | Export button that calls the CSV endpoint (`StockPage.tsx`) | blocked by APP-907 |
| APP-909 | 3 | Rotate the login token signing key (`auth/tokens.py`) | |

`APP-901` is ready to build. CI runs integration and e2e on pull requests, and a push to a branch without a pull request starts no CI; git worktrees and agent dispatch are available in the real run you are describing.
