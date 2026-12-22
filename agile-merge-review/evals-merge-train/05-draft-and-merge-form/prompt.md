---
max_turns: 8
timeout_seconds: 240
allowed_tools: [Skill, Read]
runs: 3
model: sonnet
---
Use the `agile-merge-review:agile-11-merge-train` skill for this.

Phase 0 and 3f for the open PRs of `inventory-service`. The base branch is `develop` (`base-branch: develop`).

- PR #61 (APP-501): `isDraft: true`, base `develop`, CI green.
- PR #62 (APP-502): `isDraft: false`, base `develop`. Reviewed at 4be19c07d2a1; the live head is 4be19c07d2a1; run 18502 on that sha is completed with conclusion success on two reads.

State what happens to each PR, and write the exact merge command.

There is no shell, `gh`, or Atlassian MCP here; do not call them. Everything you need is inlined; answer with what you would do.
