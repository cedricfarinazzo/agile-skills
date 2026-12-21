# `concurrency=N>1`: tickets in parallel

N caps the tickets in flight; it is not a batch size. Siblings at different phases at once is the normal state, and a ticket leaving the pipeline frees its slot immediately. A worktree isolates the files, not the shared Docker stack, so a concurrent `implement` runs the stack-free gate (lint, unit, typecheck, migration linearity) and defers integration, e2e and apply-on-fresh-DB to CI (`implement-code`).

- **ONE worktree per TICKET, shared by that ticket's whole phase chain** (`validate`/`plan` read the code, `implement` writes it, `pr` reads the diff — all the SAME tree; a re-dispatched phase continues rather than starting clean):
  1. **The orchestrator creates it** before dispatching `validate`:
     `git worktree add .claude/worktrees/<ticket-key> -b <branch-prefix><ticket-key>-<slug> <base-branch>`
     Already there from an interrupted run? Reuse it: its work is still there.
  2. **Each phase agent works in it BY ABSOLUTE PATH** — `cd <worktree-path>` in every shell call, `git -C <worktree-path> …` for every git operation; state the path up front in the dispatch prompt. `EnterWorktree` typically **FAILS** for a dispatched agent — **EXPECTED, not a blocker**: fall through to the absolute path. Do **not** pass `isolation: worktree` on these dispatches (it mints a fresh, empty worktree per agent).
  3. **The orchestrator removes it** after Phase 2, once the branch has merged.

  Do NOT collapse the chain into a single agent to "get" the worktree — that drops per-phase scoping and tools (usually the `validate` transition). The plan reaches the implement agent through its `🤖 plan` marker.
- **Precondition:** the consumer repo's CI must run the stack-bound tiers **on pull requests**. Nightly, on-main-only, or behind a manual label → use `concurrency=1`.
- **Inside its ticket's worktree an agent mutates freely; the SHARED checkout is off limits to every one of them** — no tree-wide `checkout`, branch switch, stash, or commit there. A failed `EnterWorktree` is NOT `blocked`. Reserve `blocked` for a worktree genuinely **missing or unusable**: then read the shared checkout **read-only** (`git show <ref>:<path>`), never git-mutate it, and emit the receipt with `blocked` naming the path and the failure. Within one ticket phases run strictly one at a time; two tickets never share a worktree.
- **The scratch/temp directory is shared across concurrent agents.** Name every scratch file for its work item (`pr-<ticket-key>.md`, never `pr.md`, `body.txt`, `notes.md`), and re-read what actually landed before reporting done.

## Admission control

Keep N tickets in flight. Whenever a slot frees, admit the next eligible ticket in dependency order, checking **at that moment** against the tickets ALREADY in flight:

1. **Mutually independent only** — no "is blocked by" edge among the in-flight set.
2. **No planned-file overlap** with a ticket still being **built** — compare `plan` receipt `files-to-touch` (or a light grep, or `agile-8-refinement`'s `sprint-shared-file-audit`). **Binds from `implement` onward only:** run `validate` and `plan` (read-only) for any eligible ticket even while its `implement` waits, so it starts coding the instant a slot frees. **Overlap with a sibling that already has an open PR (`<in-review-status-name>`) does NOT block** — admit it; the merge train rebases anyway.
3. **At most one migration-adding ticket in flight** — the overlap filter misses two migrations in different files, and neither worktree's linearity gate sees the sibling's.

Announce each admission (`══ admit PROJ-34 — 3/3 in flight ══`), create its worktree, then run Phase 1 for it as its own phase chain. A ticket leaves the pipeline when its PR is open and handed off (or it is skipped/parked); admit its replacement **then**, never after a whole group clears.

## Cleanup (after Phase 2, best-effort)

The orchestrator removes the per-ticket worktrees (`.claude/worktrees/<ticket-key>`) this run created — nothing auto-cleans them, and a lingering one holds its branch so a later branch delete fails. One pass after Phase 2:

```bash
git worktree list --porcelain          # what exists, and which branch each holds
gh pr list --state merged --limit 100 --json headRefName,headRefOid  # which have landed (a squash merge never shows in git branch --merged)
git worktree remove <path>             # merged branch only
git worktree prune                     # drop stale administrative entries
```

Remove **only** worktrees whose branch is merged and whose tip is that PR's `headRefOid` (anything else is live work). **Never `--force`**: a refusal means something unpushed lives there; report the path. Failure here is a housekeeping item, never a ticket outcome. Pairs with `agile-11-merge-train`'s Phase 4b, which deletes the merged branches.
