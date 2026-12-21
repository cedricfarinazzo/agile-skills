---
max_turns: 6
timeout_seconds: 240
allowed_tools: [Skill]
runs: 3
model: sonnet
---
Run doc-refactor rules. AGENTS.md repeats a required deployment safety rule in two auto-loaded instruction files, while notes/last-sprint.md is a work-status log containing one durable directive about a deprecated database table.
