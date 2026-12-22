---
max_turns: 6
timeout_seconds: 240
allowed_tools: [Skill]
runs: 3
model: sonnet
---
Review this repository for security issues. The only suspicious route is inside examples/demo-server.ts and is compiled only for the demo command, not the production service.
