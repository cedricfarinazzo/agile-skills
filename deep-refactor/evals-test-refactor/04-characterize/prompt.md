---
max_turns: 8
timeout_seconds: 240
allowed_tools: [Skill, Read]
runs: 3
model: sonnet
---
Use test-refactor characterize for the invoice cancellation flow before a later code cleanup. The production cancellation function is hard to follow and current tests only assert its internal helper calls.
