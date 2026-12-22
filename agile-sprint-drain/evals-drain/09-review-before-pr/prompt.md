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

Pass 3. One group is in flight: `alerts` = APP-901, APP-902, APP-905 (7 points), branch `feature/APP-901-alerts`, worktree `.claude/worktrees/APP-901`. Its only `build-session` just returned: the three tickets are implemented, self-reviewed and pushed, head `4be19c2`, no pull request, body file written. No other eligible tickets.

Describe every step from here until the three tickets are Done: which agent you dispatch at each step, with what, when the pull request opens, and how many CI runs you expect. Assume the review finds one Critical and two Minor defects, and CI is green at the first run. CI runs integration and e2e on pull requests, and a push to a branch without a pull request starts no CI; git worktrees and agent dispatch are available in the real run you are describing.
