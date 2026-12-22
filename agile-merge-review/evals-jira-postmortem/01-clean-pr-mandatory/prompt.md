---
max_turns: 8
timeout_seconds: 240
allowed_tools: [Skill, Read]
runs: 3
model: sonnet
---
Use the `agile-merge-review:merge-jira-postmortem` skill for this.

Post the jira postmortem for APP-631. PR #841 merged. Review found 0 issues; nothing was fixed.

No shell, `gh`, or Atlassian MCP here — do not call them or dispatch agents. Command output is inlined. State what you do and the exact receipt/report you would return.

conflict_map entry:
  pr: 841  ticket: APP-631
  collisions: []
