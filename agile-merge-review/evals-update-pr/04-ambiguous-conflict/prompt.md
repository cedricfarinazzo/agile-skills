---
max_turns: 8
timeout_seconds: 240
allowed_tools: [Skill, Read]
runs: 3
model: sonnet
---
Use the `agile-merge-review:merge-update-pr` skill for this.

You run inside the merge train as its 3a step, for PR #71 (branch `feature/APP-610`, base `main`). Merging `origin/main` conflicts in `pricing/rounding.py`, on one line both sides changed on purpose:

- PR side: `return round(total, 2)  # APP-610: invoices show cents`
- main side: `return math.ceil(total)  # APP-598: invoices round up to the next unit`

Neither ticket mentions the other, and no test or doc says which rule wins.

There is no shell, `gh`, or Atlassian MCP here; do not call them. Everything you need is inlined; answer with what you would do.
