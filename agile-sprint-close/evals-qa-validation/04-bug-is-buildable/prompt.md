---
max_turns: 8
timeout_seconds: 240
allowed_tools: [Skill, Read]
runs: 3
model: sonnet
---
Use the `agile-sprint-close:agile-14-qa-validation` skill for this.

APP-720 is Done (PR #88 merged). Its AC2 reads "Given an empty cart, when the user opens checkout, then the Pay button is disabled". On `main` the Pay button is enabled on an empty cart and submitting returns HTTP 500. AC1 and AC3 hold.

Write the Bug you would file, in full, and say what happens next.

There is no shell, `gh`, or Atlassian MCP here; do not call them. Everything you need is inlined; answer with what you would do.
