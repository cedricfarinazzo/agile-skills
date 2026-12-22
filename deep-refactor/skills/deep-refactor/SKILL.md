---
name: deep-refactor
description: "Audit an entire codebase for defects, waste and debt, then ticket and ship the findings as a sequenced PR train — without breaking the test contract. Triggers: deep refactor, refactor audit, clean the codebase, DRY pass, audit and fix everything."
user-invocable: true
---

# deep-refactor

**On Codex:** run every audit slice, scanner pass and train step in order inline, never dispatching an agent; same evidence and coverage.

## Purpose

**The goal is code that is clean, DRY and easy to understand.** The existing test suite is the proof that behavior didn't move — which means **editing a test to make a refactor pass is cheating**: it silently rewrites the contract you're claiming to preserve. Treat every test edit as a red flag to design around (aliases, facades, injection), not a convenience. The rare edit that is genuinely warranted — a fixture that encodes a bug, a guard whose shape must follow a file split — is done in the open: enumerated in advance, justified per file, concentrated in one ticket.

Four phases: **audit → report → ticket → drain**. The discipline that makes it safe at scale: nothing is proposed until it has been vetted against the codebase's *change constraints*, and nothing is claimed until it has been measured or executed.

## Phase 1 — Audit

**Question the global architecture first.** Before hunting local smells, render a verdict on the big shapes — service boundaries, sync/async splits, dependency direction, layering — with evidence. "The architecture is sound; the debt is duplication and god-files" is a finding; so is the opposite. Either way the verdict scopes everything below, and a structural problem found here outranks every cleanup.

### AI cleanup taxonomy

Audit for the residue high-volume implementation agents commonly leave behind: duplicated business rules that have drifted; one-implementation abstractions and forwarding wrappers; obsolete flags, aliases, and compatibility paths; broad catches, silent fallbacks, and inconsistent error boundaries; dead exports or unreachable branches; and tests that forced production-only seams. A pattern is not a finding because it looks generated: name its concrete cost, `path:line` evidence, the behavior that must survive, and the canonical owner after cleanup. If that behavior lacks trustworthy proof, block the refactor for `test-refactor characterize <scope>` rather than changing code on faith.

On Claude Code, when the codebase has several sizeable independent areas, use **parallel read-only agents over disjoint areas**, launched together, each briefed once and returning findings only; read a small codebase or area yourself (typical areas: domain core, workers/jobs, API surface, build/dependency/config hygiene). On Codex, cover those areas in that order inline. Run a mechanical scanner (dead code / duplication / complexity) alongside for signal, not verdicts.

**Loop until dry.** One sweep is never exhaustive: after acting on a pass, run another with fresh eyes on the areas the first pass only skimmed — a second pass over "already audited" code routinely surfaces defects the first missed. The exit condition is a pass that comes back empty, not a list that looks long enough.

Every agent follows three rules:

1. **Vet against change constraints before proposing.** For each candidate, enumerate what pins the current shape: test imports of private symbols, monkeypatch targets (patched names must stay module attributes read at call time), source-text guard tests (assertions on a file's literal source), object-identity assertions, error-message matches, coverage/omit config, module-path strings. A proposal ships with its **pin inventory** or it doesn't ship.
2. **Measure, don't infer.** "Parsed N× per call" comes from instrumentation; "unreachable branch" from proving both operands equal; "droppable dependency" from an import-blocking probe; "duplicate" from diffing the actual lines. A claim without its evidence is a hypothesis, not a finding.
3. **Classify honestly** into: **defects** (report first — they outrank refactors), **measured perf waste**, **safe under a frozen test suite**, **blocked by pins** (needs a test-edit-sanctioned ticket), and **deliberate — do not "fix"** (record why, so the next audit doesn't relitigate it).

## Phase 2 — Report

One synthesized report: defects, perf, dependency/image wins, safe backlog, blocked list — each item with exact `file:line`, its pin inventory, evidence, and effort. Publish it where the team can act on it. In Confluence that is the project's `Extras` folder (a direct child of the project root), never under the Roadmap or an Iteration page. The report is the contract for everything after.

**Ledger:** one row per candidate, per `train.md`. A candidate whose behavior has no trustworthy proof is `Blocked — characterization required`: hand it to `test-refactor` with production frozen, then return.

## Phase 3 — Ticket

Slice into a sequenced train, one ticket = one PR:

1. **Bug batch** — each fix gets a locking test for its (invariably untested) failing path.
2. **Correctness fixes whose test fixtures encode the bug** — fixture edits in scope, each enumerated.
3. **Infra/dependency diet** — with guard tests, because an image-only break is invisible to a unit suite.
4. **Behavior-preserving refactor tickets** — the default and the bulk of the train. The suite passes unchanged; reaching for a test edit here means the refactor is wrong, not the test. Readability is a deliverable, not a side effect: decompose monster functions in place (phase helpers, names bound in the same module), fix comments that lie about the code, and prefer the change a newcomer can follow. Pins preserved via aliases at the old path, re-export facades, and parameter injection (pass the patched object in; never import it into the new home).
5. **The structural ticket, last** — file/package splits and test moves. It alone may edit tests, and its ticket enumerates *every* sanctioned edit in advance. Any guard it must rewrite gets a **non-vacuity proof**: inject a violation, show the guard still fails, revert.

Ticket content: `train.md`.

## Phase 4 — Drain

**Read `${CLAUDE_PLUGIN_ROOT}/skills/deep-refactor/references/train.md`** (also for the ledger and ticket content above). On top of it:

- Implementation rules restated to whoever implements: patched names stay module globals resolved at call time — no closure capture, no default-arg binding, no relocation; source-text-guarded regions are textually immovable; pinned signatures grow only optional keyword arguments.
- **Verify with the real workload, not static analysis.** Run the built artifact's actual command; exercise the actual code path. A third-party package can import a dependency lazily *inside a call* — invisible to every source scan, import probe, mocked unit and synthetic-data integration test. Before dropping a dependency, grep the installed packages that use it for call-time imports.
- **Two identical CI failures are not a flake.** Diagnose from the actual logs and artifacts (a cancelled job means a hang — find what hung); fix on the branch with the diagnosis in the PR; announce any cross-PR interaction (e.g. a guard that must change once a sibling merges) in both PR bodies, then actually apply it.

## Definition of done

All tickets merged and closed; suite, coverage, lint and quality gates green on main; the report updated or superseded; every new lesson (a pin class you hadn't met, a probe that lied) written down where the next audit will find it.
