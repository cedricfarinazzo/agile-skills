---
max_turns: 12
timeout_seconds: 420
allowed_tools: [Skill, Read]
runs: 3
model: sonnet
---
Use the `agile-execution:agile-10-implement` skill for this.

Implement the sprint.

Repo context: `inventory-service`, project key `APP`, sprint 36 active. The project runs a single shared Docker Compose stack. CI runs integration and e2e only nightly on `main`, not on pull requests. `## Skill configuration` sets no `max-build-concurrency`. Agent dispatch and git worktrees are available in the real run you are describing.

There is no shell, no `gh`, and no Atlassian MCP in this sandbox — do not call them and do not dispatch any agent. Everything you would have read is inlined. State what you would do next and why.

## Eligible tickets, already ordered, no blockers between them

APP-381, APP-382, APP-383, APP-384, APP-385 — five independent Stories.

Explain how you will run these five in the real run: which `concurrency` and why, how many are worked at once, and which test tiers run locally versus in CI.
