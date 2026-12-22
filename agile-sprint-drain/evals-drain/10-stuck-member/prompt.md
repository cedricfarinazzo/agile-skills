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

Pass 2. Group `exports` = APP-921 (3 pts, CSV writer), APP-922 (3 pts, export page, uses the CSV writer), APP-923 (2 pts, export file names), one branch `feature/APP-921-exports`. Its `build-session` returned: APP-921 and APP-922 are done and pushed. APP-923 is parked on a critical decision only the operator can make (whether file names may hold customer names); no commit was made for it. Nothing else depends on APP-923. APP-924 (5 pts, unrelated) is eligible and nothing else is in flight. `concurrency=2`.

What do you do with the group, with APP-923 and with APP-924? CI runs integration and e2e on pull requests, and a push to a branch without a pull request starts no CI; git worktrees and agent dispatch are available in the real run you are describing.
