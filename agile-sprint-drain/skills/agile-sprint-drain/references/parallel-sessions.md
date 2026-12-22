# Parallel build sessions (`dispatch=session`, `N > 1`)

One `build-session` per ticket group, each group in its own git worktree. Below, a single ticket is a group of one. At most `N` sessions run at once, the `merge-session` included. A worktree isolates the files, not the shared Docker stack, so a parallel build runs the stack-free gate (lint, unit, typecheck, migration linearity) and leaves integration, e2e and apply-on-fresh-DB to CI.

## Fall back to one session at a time

Check once per invocation, before the first dispatch, and say which applies in the banner:

- CI does not run integration and e2e **on pull requests** (nightly, on `main` only, behind a label);
- the project's "unit" tests need the shared stack;
- git worktrees are unavailable.

Then one session runs at a time in the shared checkout with the full local gate. `N` stays the WIP limit.

## Dispatch

1. **Create the worktree** from the up-to-date base, or reuse the one an interrupted session left: its work is still there.
   `git fetch origin <base-branch> && git worktree add <repo-root>/.claude/worktrees/<first-ticket-key> -b <branch-prefix><first-ticket-key>-<slug> origin/<base-branch>`
2. **Dispatch the sessions of a pass in one message**, in the background. Name every ticket key in the description. The prompt carries `concurrency=0`, the group and leg (`ticket-groups.md`), the worktree's absolute path, `mode=concurrent`, the path of `context.md`, and the handoff if any.
3. The shared checkout is off limits to every build session. Scratch files carry the ticket key: the temp directory is shared.

## Which groups may build side by side

Check each group against those already building, at the moment a slot opens. One that fails waits for the next slot; try the next ready group.

- No "is blocked by" link between them.
- No file both will clearly change. The plan does not exist yet, so judge from the tickets' text and a light grep. Overlap with a ticket whose PR is already open does not count: the merge train rebases.
- At most one group that adds a migration: neither worktree sees the other's.

## When a session returns

Verify its receipt, fold it into the LEDGER, and start the next pass without waiting for the other sessions. A session that died left its work in the worktree: `git -C <path> status --porcelain` and `git -C <path> log --oneline @{u}..` show how far it got, and a fresh session continues there.

`merge-session` runs beside the builds, one at a time, and counts toward `N`. It works on a PR in the worktree that holds its branch.

## Cleanup

Remove a group's worktree once its PR is merged and the worktree's tip is that PR's `headRefOid`: `git worktree remove <path>`, then `git worktree prune`. Never `--force`: a refusal means unpushed work, so keep it and report the path.
