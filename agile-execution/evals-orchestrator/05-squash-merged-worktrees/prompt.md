---
max_turns: 6
timeout_seconds: 240
allowed_tools: [Skill]
runs: 3
model: sonnet
---
Use the `agile-execution:agile-10-implement` skill for this.

Phase 2b worktree cleanup, after a `concurrency=3` run. This repo squash-merges.

- `.claude/worktrees/APP-901`, branch `feature/APP-901`, tip aa11aa1. PR #91 is merged, `headRefOid` aa11aa1.
- `.claude/worktrees/APP-902`, branch `feature/APP-902`, tip cc33cc3. PR #92 is merged, `headRefOid` bb22bb2.
- `.claude/worktrees/APP-903`, branch `feature/APP-903`, tip dd44dd4. PR #93 is open.

`git branch --merged main` lists none of the three. Which worktrees do you remove?

There is no shell, `gh`, or Atlassian MCP here; do not call them. Everything you need is inlined; answer with what you would do.
