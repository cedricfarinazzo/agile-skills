---
name: merge-fix-until-satisfied
description: "Fix every PR review issue, commit, push, re-check until satisfied. Triggers: fix all, fix everything, /fix-until-satisfied. After merge-review-pr."
---

# merge-fix-until-satisfied

**On Codex:** run inline under the calling orchestrator, never dispatching an agent; same gates and receipt.

**On a Forgejo or Gitea repository** (`forge: forgejo` in the Skill configuration): run every `gh` command below as `agile-forge`, same arguments. It comes with the `agile-forge` plugin; without it, stop and say so.

## Purpose

Fix every issue from a PR review, commit, re-examine, repeat until satisfied. The `"Satisfied. No remaining issues."` verdict is the contract callers (`agile-11-merge-train` 3c) gate on.

**Input:** the issues from the current session (`merge-review-pr` output or an inline review). No review yet → run `merge-review-pr` first.

**With 0 issues, still run and still emit the verdict.** Phase 1 is then a light cleanup of the changed files.

**Cleanup threshold — obvious and low-risk only.** In scope: an unused import, a dead branch, a misleading name, copy-paste worth extracting (≥3 lines), a comment the code contradicts, a magic number that wants a named constant, an f-string SQL that wants bound params. Out of scope (report it as a follow-up instead): a restructured class hierarchy, a new abstraction layer, splitting a module, renaming a public API, or touching any file the PR did not already modify. Unsure whether it is an improvement → leave it. The cleanup belongs in the PR being merged, not sprawled into adjacent code.

## Phase 1 — Fix

No review issues and nothing ugly spotted → skip to Phase 3. Otherwise, per issue (critical first, then minor):

1. **Read the full file before editing** — never edit from diff context alone.
2. Apply the fix.
3. **Grep for analogous sites.** Fixing a field name means grepping every test file for the old name; a wrong port in one docstring means checking its siblings. One fix, then the sweep.
4. Run the project's linter on the file (`ruff check`, `eslint`, `golangci-lint`, …). Markdown / YAML / TOML / JSON have no linter — just verify the file still parses.

**Under a round budget (`round=` from the caller, e.g. `agile-11-merge-train`):** this is the only fix push before a final delta review. Fix only the findings named, with the smallest change that resolves each. No opportunistic cleanup, in verification mode too, and no analogous-site sweep beyond files the fix touches; every extra edit is new surface for that review.

**"Fix all" means fix all, including every Minor.** Minor is a severity, not permission to punt. The only acceptable skip is genuinely separate work in files the PR did not already touch, never one that is merely more effort — name it as a follow-up in the receipt, for the postmortem and the train's report; do not create the ticket. Never declare Satisfied with unaddressed Minor findings on the report.

If a fix reveals a deeper problem, escalate and explain before proceeding.

## Phase 2 — Commit & push

No-op Phase 1 → skip to Phase 3. Otherwise group related fixes into one commit and separate unrelated ones. Keep opportunistic cleanup separate from review-issue fixes: `refactor(scope):` / `style(scope):` for cleanup, `fix(scope):` for review corrections.

```
fix(<scope>): <ticket> <imperative summary>

<body only if the why is non-obvious>
```

**Lint before the push.** Run every command the CI lint job runs on the tree you are about to push, not only Phase 1's per-file linter, and read each real exit code. Fix and re-run until each exits 0; a lint failure CI finds costs the caller a whole 3e round.

Then `git push origin <branch>` where `<branch>` is whatever HEAD is on (`git rev-parse --abbrev-ref HEAD`) — a PR feature branch, or `main` itself when a person runs this on a post-merge follow-up outside the autonomous loop. Inside the loop work lands only through a PR, and the agile-mods push guard refuses a push to `main`.

**Check the branch before committing.** Work in the location your prompt names (`cd <path>`, `git -C <path>`), often a worktree `agile-10-implement` left, and confirm `git -C <path> rev-parse --abbrev-ref HEAD` is the PR's branch. If it is not, above all if it says `main`, stop and return `blocked` without committing.

## Phase 3 — Re-examine

Re-read every file changed, in the original PR and in the fixes. Did a fix introduce something new (did every reference update)? Are there analogous issues in untouched files? Does the test-suite `CLAUDE.md/AGENTS.md` need updating?

## Phase 4 — Verdict

**Satisfaction is a multi-gate check, not a vibe.** Emit `"Satisfied. No remaining issues."` only when every gate below is provably green; any failure loops back to Phase 1.

**Do not poll or wait for CI.** Capture the latest run id before pushing (`gh run list --branch <branch> -L1 --json databaseId`), push, then emit the receipt immediately naming that pre-push run id and the pushed sha. Waiting for the post-push run is the caller's gate (`agile-11-merge-train` 3e); a poll loop here burns the whole step's budget and returns nothing.

0. **No PR yet** (a branch reviewed before its PR opens): gates 1 and 4 have nothing to read. Record `CI: no PR yet`, and check that the branch contains `origin/<base>`.
1. **CI accounted for** — read the checks on branch HEAD once (`gh pr view <N> --json statusCheckRollup,mergeStateStatus`). A non-SUCCESS conclusion on a pre-existing run must be diagnosed and fixed here. An in-progress or not-yet-started run on the tip *you just pushed* is not a gate failure — record the pre-push id + pushed sha and hand off. One read, no loop.
2. **Lint clean** — the project linter exits 0 across all touched paths.
3. **All ACs satisfied** — walk the Jira ticket's AC list one by one; if you cannot point at a specific line, it is not satisfied.
4. **PR up to date with its base** — `gh pr view <N> --json mergeable,mergeStateStatus` returns `mergeable: MERGEABLE` and a `mergeStateStatus` other than `BEHIND` / `DIRTY`. Those two, or `CONFLICTING` → invoke `merge-update-pr` before declaring satisfaction. `BLOCKED` / `UNSTABLE` only says checks or a review are pending: gate 1 covers the checks.
5. **Implementation quality** — re-read the changed files (diff context is not enough): clean, DRY, no dead branches, no duplication worth extracting, no misleading names, no contradicted comments, no unused imports, no unnamed magic numbers. Anything surfacing here goes back through Phase 1.

**When a repo convention contradicts the DoD wording, follow the convention and record a `Conscious accept:`**: what the DoD asks, what was done, why the convention wins, where the equivalent coverage lives, and that it was deliberate. It goes into the postmortem. `none` is a real value.

```
Satisfied. No remaining issues.
- CI: pre-push run <run-id>, pushed sha <sha> — caller gates the fresh run
- Lint: clean
- ACs: <N>/<N> verified against specific lines
- Conscious accept: <DoD asks X> → <did Y per convention Z>; equivalent coverage at <file:line>; deliberate   |   none
- Rebase: branch up to date with main, no conflicts
- Implementation: <one-line quality assessment>
```

Not satisfied → name which gate(s) failed and what blocks them, then loop back to Phase 1.

Always end with the verdict receipt; what stops you goes in a `blocked` field, never a question. Write its fields as full sentences: the merge train acts on them.
