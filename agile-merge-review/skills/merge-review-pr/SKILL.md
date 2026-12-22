---
name: merge-review-pr
description: "Deep PR review: read every changed file in full, check correctness/security/naming/tests/docs/ACs. Report by severity. Triggers: review pr, /review-pr. Use instead of /review for file-level depth."
---

# merge-review-pr

**On Codex:** run inline under the calling orchestrator, never dispatching an agent; same gates and receipt.

**On a Forgejo or Gitea repository** (`forge: forgejo` in the Skill configuration): run every `gh` command below as `agile-forge`, same arguments. It comes with the `agile-forge` plugin; without it, stop and say so.

## Purpose

**Independent review of an open PR by someone other than its author** — the authoritative pre-merge gate before code lands on `main` (invoked by `agile-11-merge-train` 3b). The implementer already self-reviewed in `implement-review`; this is the second pair of eyes. Do not trust the author's self-assessment: verify against the spec and the ADR yourself. (The third layer, `agile-13-sprint-closeout`, reviews the whole sprint against its goal, not one PR.)

Reads every changed file in full — not just the diff — and reports findings by severity with a verifiable receipt. Under the merge train it runs in a dedicated subagent with a fresh context, and the orchestrator checks that receipt before the PR advances.

## Input

PR number from args; if absent, `gh pr list --state open` and ask.

**Branch mode** — the caller may pass `branch=<name>` and `head=<sha>` before a PR exists. Use `git diff --name-only $(git merge-base origin/<base> <sha>) <sha>` for the file list, the same range for the diff, and the keys and body file it gives you in place of the PR's. Everything else is unchanged, the receipt included.

**Delta mode** — the caller may pass `reviewed=<sha>` (the post-fix re-review at `agile-11-merge-train` 3f). Scope the read to the delta, `git diff <sha>..<headRefOid>` (two shas, two dots, no `--stat`, `-w` or `--diff-filter`; one `-- <path>` diff per file when the whole diff is over 25,000 characters): the files it changes need no full reread, though you may read one in full for context. Re-verify every AC the delta affects, and report the new `headRefOid` as the reviewed sha. The already-reviewed remainder is not re-read. Findings are limited to what the delta changed or broke — a line it edited, or behaviour it altered elsewhere. Something you notice in code an earlier round passed goes under `out-of-delta` notes, not findings: re-opening passed code is what keeps a review/fix loop from converging. Everything else here is unchanged.

## Steps

1. `gh pr view <N> --json title,body,headRefName,baseRefName,headRefOid,additions,deletions,changedFiles` — record `headRefOid` as the reviewed sha. A review is a statement about one tree; the caller gates the merge on this sha and re-dispatches you on the delta if the branch moved.
2. Extract every Jira key from `title` (`[ABC-123]`), else the one in `headRefName` (`feature/ABC-123`). With several keys, verify the ACs of every ticket, list findings per ticket, and check that each ticket's changes are its own; the prefix regex is per-repo config, default `[A-Z]+-\d+`. No key found → continue and apply the no-spec rule in step 4.
3. `gh pr diff <N>` for the full diff.
4. For every file in the diff, read the full file at the reviewed sha — `git show <headRefOid>:<path>`, never from the working tree. The checkout may be on another branch and concurrent work uses worktrees, so a working-tree read is a statement about the wrong tree. State the sha in the receipt. One file per command, with the sha written out (a shell variable set to it on the same line also works) and the path from the repo root (not `./`), single-quoted when it holds special characters, its output printed plainly (not sent to a file or `/dev/null`); a file too large for one read (over 25,000 characters: check with `| wc -c`) is read in consecutive ranges sized by characters, not lines, `git show <headRefOid>:<path> | sed -n 1,212p`, then `213,398p`, and so on to the last line. Long-line files (docs, locales, JSON) need short ranges.
5. Cross-reference against:
   - the project `CLAUDE.md/AGENTS.md` and the relevant sub-directory equivalents;
   - **the Jira ticket's ACs — the authoritative spec** (`mcp__atlassian__getJiraIssue` with the configured `cloudId`). The PR body's restatement may be stale; where they diverge, trust Jira and flag the divergence as Minor. No Jira key and no PR-body ACs → Critical, block: the PR has no spec to review against.
   - any `🤖 <!-- agile:spec-correction -->` comment on the ticket, read *with* the ACs and before the diff;
   - existing test files referencing changed code (field names, API contracts, ports).

## Review lenses (check all)

**Correctness**
- Wrong API usage (e.g. ORM `func.literal()` instead of `text()` for scalar server defaults); logic errors, wrong types, missing null handling; model ↔ migration ↔ test consistency.
- A change called cosmetic that touches control flow needs every branch compared, falsy, zero and absent values included (`continue` leaves a default that an assignment overwrites).
- Test helpers that clear `sys.modules` by substring (`if "X" in mod`) also drop unrelated modules: Critical, order-dependent failures. Hardcoded future dates in fixtures: Minor.

**Security** — secrets hardcoded or logged; missing auth checks on endpoints; input unvalidated at system boundaries; SQL injection via f-string interpolation (require parameterised queries).

**Naming & conventions** — casing per project standard (GraphQL field names especially); explicit constraint names on PK/FK/Unique; file/function/variable naming per `CLAUDE.md/AGENTS.md`.

**Test coverage**
- **A guard test must reach the guard it names:** state which guard each negative assertion trips and why no earlier layer (length, type, nullability, foreign key, validator) rejects the input first.
- Every AC has a corresponding test; test-docstring connection details match the testing stack; teardown leaks nothing between runs; no stale field names after a rename.
- **Env-gated tests must still be import-clean.** Tests behind feature flags skip at runtime, but their imports and name references execute at collection time — a missing import or undefined name is a Critical bug masked by the gate.
- **Router/auth-guard introduction cascade.** If the PR adds routing guards or redirect-on-mount logic, grep existing E2E tests for navigation patterns that may now redirect unexpectedly — each stale DOM assertion is Critical.

**PR description claims — the body is part of the artifact under review.** It is a *claim about the diff*, not evidence; a claim contradicted by the diff is a finding and a fabricated one is Critical.
- **AC-coverage table:** open the test file each row cites and confirm the test exists and exercises what the row claims. A row citing a missing file, a test name not in it, or a test containing none of the claimed calls → Critical.
- **Test-tier / checklist claims** — "integration test added", "e2e updated", "migration tested" — must each trace to a changed file. A ticked box with nothing behind it → Critical.
- **Files/scope claims** describing changes the diff lacks, or omitting a file it changes → Minor, or Critical if it hides a risky change.

**Corrected ACs.** An AC can name a file, test or symbol that does not exist. The implementer then posts a `🤖 <!-- agile:spec-correction -->` comment and satisfies the AC by intent. Read those comments with the ACs and review against the correction: flagging a diff that matches the intent is a false Critical. Check the correction's evidence like any other claim. A deviation with no posted correction, or a wrong or unevidenced one, is Critical. Name the correction in that AC's binding.

**Documented invariants.** Review against the invariants the diff touches (root and sub-folder `CLAUDE.md/AGENTS.md`, architecture docs). A change that makes a documented invariant false is a defect even when the code is right: an invariant widened without its doc, a "KNOWN LIMITATION" comment left after the limitation is gone, a new domain concept with no conventions entry where its siblings have one. Check that a doc entry is accurate, not only present.

**Documentation** — test-suite `CLAUDE.md/AGENTS.md` updated (structure tree, coverage table, run command); backend/frontend `CLAUDE.md/AGENTS.md` updated if a new convention was established; AC text not stale.

**Migrations (where applicable)** — `server_default` uses `text()` not `func.literal()`; drop order is the reverse of create order; FK targets schema-qualified where multiple schemas exist; time-series/hypertable creation order vs the base table.

**A new or tightened lint rule** must hold on every file it covers in the rebased tree, siblings merged since included: find it with `git diff main HEAD -- scripts/lint_*.py .github/workflows/*.yml`, run it, and `grep -rn '<old-pattern>' <target-paths>`. Any hit is Critical: the first commit on `main` would fail.

## Output format

**No preamble, no Overview/Summary section, no praise section** — they prove nothing, the caller verifies nothing with them, and the orchestrator pays for them in context. Open on the fields. Prose belongs *inside* a finding and inside a per-AC binding: that is where it is the value, since a finding compressed to a label cannot be acted on.

```
## PR #<N> Review — [title]

Reviewed sha: <headRefOid>   (delta-review only: reviewed `<old-sha>..<new-sha>`)

### Files read in full
- `path/a.py` (123 lines)
- `path/b.md` (45 lines)

### Lens verdicts (one line per lens — cite or N/A)
- Correctness ...... ✅ `file:line` <what confirmed>  |  ❌ see Critical
- Security ......... ✅ `file:line`  |  N/A because <no new endpoint/input>
- Naming/conventions ✅ `file:line`
- Corrected ACs ..... <AC<N> → correction comment verified>  |  N/A no corrections
- Invariants/conv. .. ✅ <invariant touched → still true at `doc:line`>  |  N/A none touched
- Test coverage .... ✅ `file:line`
- PR-body claims ... ✅ <each AC row / tier claim traced to a changed file>  |  ❌ see Critical
- Documentation .... ✅ `file:line`  |  N/A
- Migration ........ N/A  |  ✅ `file:line`
- Lint-rule cascade . N/A no new lint rule  |  ✅ swept <paths> on the rebased tree — 0 hits

### AC verification (every AC → the line that satisfies it)
- AC1 → `file:line` <how satisfied>      (an AC with no line = not satisfied = Critical)

### Critical
- **<short title>** (`file:line`): <problem> → <fix>

### Minor
- **<short title>**: <problem> → <fix>
```

**The caller verifies this receipt — it is not a self-attestation.** Four fields make a shallow review impossible to hide: the reviewed sha (and the sha every file was read at); Files read in full (rejected if ≠ `gh pr diff <N> --name-only`; a partial `offset`/`limit` read does not count); lens verdicts (a bare ✅ with no citation is rejected — you cannot pass a lens without pointing at what you checked); AC verification (every AC → a `file:line`, in the clean path too).

Two-tier severity is deliberate — no "Moderate"/"Suggestion"/"Nit". Promote a borderline item to Minor or omit it; the absent third bucket forces a yes/no call.

No issues found → state "Satisfied — ready to merge." and why. The Files-read, Lens-verdicts, and AC-verification sections are still mandatory: a clean verdict with no evidence is a rubber-stamp and is re-dispatched.

**Review-only — this skill does not merge, monitor CI, or close the loop.** Return after the report; the caller continues to 3c (`merge-fix-until-satisfied`) → 3e (CI) → 3f (merge) → 3g (`merge-jira-postmortem`). Never append "should I merge now?".

## Severity calls

| Finding | Severity |
|---|---|
| Wrong `server_default` pattern (causes ORM autogenerate drift) | Critical |
| Schema ↔ test field-name mismatch | Critical |
| A documented invariant or convention the diff makes false | Critical |
| Stale AC text | Minor |
| Missing run command in the test-suite `CLAUDE.md/AGENTS.md` | Minor |
| Project-structure tree drift (new file, tree not updated — helpers too, not just tests) | Minor |

**Cross-PR file overlap is a review signal, not a finding.** If the diff touches a file other open PRs also touch, report it as a `Cross-PR overlap:` field (the file + the other PR/ticket) so the postmortem can record the Jira-link recommendation.

Never report an issue without a specific fix. Report prose stays in normal English — it is a permanent record read later by the merge train, the postmortem, and humans in Jira.
