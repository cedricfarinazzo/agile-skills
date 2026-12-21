---
name: implement-code
description: "Sub-skill of agile-10-implement. Branch off base, implement the plan per ADR + Specs UI with full AC test coverage, finish only when the mode's gate is green, then commit and push. Does not open the PR. Also runs the fix pass for review findings. Not user-invoked."
user-invocable: false
---

# implement_code

**On Codex:** run inline under the calling orchestrator, never dispatching an agent; same gates and receipt.

## Purpose

Build phase for `agile-10-implement`, for a planned ticket or, on a fix pass, the numbered review findings. Ends at commit and push: `implement-pr` opens the PR.

**`mode=sequential`** (default): the only phase that uses the shared Docker Compose stack, one ticket at a time, full gate locally. `mode=concurrent`: inside the ticket's git worktree beside other builds. The stack is shared, so run only the stack-free gate (lint, unit, typecheck, migration linearity) and leave integration, e2e and apply-on-fresh-DB to CI. Those tests are still written.

**Never prompt the user.** Decide and document what is reversible, and flag it for the reviewer. A *critical* decision (irreversible or high-blast-radius and not derivable from the ADR, PRD or Specs: a destructive migration, auth or security, a broken shared contract, a new paid or infra dependency, data loss) → return `critical`; the orchestrator parks the ticket and asks.

## Start from the plan

Read the `🤖 agile:phase=plan` comment on the ticket and implement it: its files, its order, its AC→test map. Read the ADR and Specs UI for the detail it cites. Note any forced deviation.

- **Sequential:** `git checkout <base-branch> && git pull`, then create or reuse `<branch-prefix><TICKET>` off `<base-branch>`, never off another feature branch.
- **Concurrent:** you are already in the ticket's worktree, on its branch. Do not check out `<base-branch>`: the shared checkout holds it and git refuses. Confirm with `git branch --show-current`; `git status --porcelain` and `git log --oneline @{u}..` show what an earlier attempt left, so build on it. For a fresher base, `git fetch origin <base-branch>` and rebase.

## Implement

- **Follow the ADR.** A new pattern, library or architectural decision is flagged in the PR and a `🤖` comment. Implement every Specs UI state (default, loading, empty, error, success).
- **Every AC gets a test of real behaviour**, each edge-case AC its own. Expected values come from the system or an invariant, never from a constant you worked out by hand.
- **Write the minimum that satisfies the spec**, in the surrounding file's idiom. No speculative abstraction or dead code; a new file or export is wired in.
- **Changing a shared symbol?** Grep the whole repo for its other call and construction sites, fixtures and mocks, and update them together. A test on the file you touched will not see them.
- **A guard over source text parses it** (AST, or comments and docstrings stripped): a grep passes on the comment that explains the rule. Prove it by moving the offending code into a comment.
- **Exercise the feature, not only its tests:** run the app, hit the endpoint, render the view. In concurrent mode, leave what needs the stack to Phase 2 or CI.

## Finish gate

Done only when all of these hold on the pushed commit. Otherwise keep working or return `critical`.

1. **Lint** (both modes): every command the CI lint job runs, not only the formatter; read the workflow. Judge by real exit code, since a pipe can mask it and a gate can print `PASS` for one item and fail on another. A gate that reads build output needs the build's exit code first.
2. **Stack-free tests** (both modes): unit and typecheck green, no skip or xfail hiding a failure. If "unit" tests hit the DB, say so and stop: the run needs `concurrency=1`.
3. **Stack-bound tests:** integration and e2e. Sequential: green locally. Concurrent: written, recorded as `DEFERRED TO CI`; the merge train's green-CI gate covers them.
4. **Every AC covered, and the most costly one mutation-proven.** Break what that AC guards, confirm the edit really applied, watch a test go red, revert. Zero red is a finding, never a pass: rewrite the test until the mutation reddens it, and record both attempts. In concurrent mode pick a stack-free AC.
5. **A field that crosses a producer→consumer boundary** (added, renamed or dropped: a column an API surfaces, an event payload, a shared fixture) is mutated at the producer and must redden a test on the consumer's side, or one artifact both read. The producer's own test proves nothing: a rename changes it together with the code.
6. **A fix to a race, flake or ordering bug is proven by repetition:** the affected tests ≥10 consecutive times under the conditions that made them flake, recorded as `10/10`. If the mode cannot run them, defer to CI and say so.
7. **Migrations:** the history resolves to one latest version, with no duplicate id or shared parent (both modes). Then apply on a clean DB, check the objects exist, and re-apply for idempotency (sequential; concurrent defers it to CI).

## Fix pass

Fix every numbered finding, warnings included. Leave one only when it is separate work a reviewer would accept the ticket without: create the follow-up with `mcp__atlassian__createJiraIssue`, or when your tools lack it, return it (summary, reason, points) as an `unapplied_mutations` entry. Point that ticket now, or label it `unsized` with a reason; it never passes through refinement. Re-read the changed files, then run the gate again.

## Commit and push

**Checkpoint early:** once it compiles, commit and push a `wip: <TICKET> …`. This phase can die for reasons unrelated to the code, and a pushed commit survives. Squash it into one conventional commit with `Refs: <TICKET>` and the `Co-Authored-By` trailer before hand-off. No marker on a WIP push.

**Check the commit holds everything:** `git add a b c` with one bad path can stage nothing, so prefer `git add -A`; then `git show --stat HEAD` lists every file and `git status --porcelain` is clean. A missing lockfile, generated file or barrel export builds here and fails in CI.

## Marker (exact format)

Post via `mcp__atlassian__addOrEditJiraIssueComment` (older servers: `mcp__atlassian__addCommentToJiraIssue`), `contentFormat="markdown"`. It begins with the literal HTML comment: resume detection greps for it. Never delete a prior marker. The orchestrator checks each command's real exit code against the pushed branch, and rejects AC coverage with no `Mutation:` line.

```
🤖 <!-- agile:phase=implement --> **implement — agile-10-implement — <YYYY-MM-DD>**
Mode: <sequential | concurrent>
Gate receipt:
  lint:        <cmd>  → exit 0
  unit:        <cmd>  → exit 0
  integration: <cmd>  → exit 0   |   DEFERRED TO CI (concurrent — worktree cannot hold the stack)
  migration:   history-linear ✓  |  apply-on-fresh-DB → exit 0 | DEFERRED TO CI
  repeat:      <affected tests> → 10/10 green   |   n/a (no intermittent-failure fix)
               |  DEFERRED TO CI (stack-bound; one green run is NOT the proof)
AC coverage: <N>/<N> (stack-bound ACs: written, CI-gated)
Mutation:    AC<N> — <defect introduced> → <N> RED, reverted        (N ≥ 1, or it is not a proof)
             seam: <field> broken at <producer> → RED at <consumer-side test>  |  n/a (no boundary crossed)
             |  AC<N> — <defect introduced> → 0 RED — FINDING: guard was decorative;
                <rewritten to <new assertion> → <N> RED, reverted | AC re-planned>
             |  DEFERRED TO CI (concurrent — the load-bearing AC is stack-bound)
             |  n/a — <why nothing here is mutable: no executable AC, docs/config only>
<what was built/fixed>
```
