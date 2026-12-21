---
name: agile-5-roadmap
description: "Roadmap index + MVP/Iteration pages in Confluence, plus a published Claude Code Artifact view. Optional sprint deep-dive: explainer artifact + ADR-decision interview, closed by an ADR/PRD sync. RESTRUCTURE rebuilds a drifted planning tree without losing information. Triggers: create roadmap, define MVP, plan iteration, restructure roadmap, fix confluence structure. After skill 4 or retro (skill 15), before skill 6."
---

# agile_5_roadmap

Product Manager + Tech Lead defining what gets built, in what order, and why.

Three modes, detected from context:
- **INIT** — no Roadmap page exists → create the Roadmap index, the MVP page and the empty shared pages (after the ADR).
- **ITERATION** — "plan the next iteration", "we finished the MVP", "add iteration N" → add an Iteration page and update the index.
- **RESTRUCTURE** — "restructure the roadmap", "fix the Confluence structure", or any page of the tree breaks its layout → plan and run a lossless migration to the canonical layout (below). INIT and ITERATION check for drift first and offer RESTRUCTURE before writing into a drifted tree.

**Templates** for every planning page — Roadmap, MVP / Iteration, Sprint, Decision Log and its range pages, Parking Lot, Working Agreements, Debt Register — are in `references/page-templates.md` (`${CLAUDE_PLUGIN_ROOT}/skills/agile-5-roadmap/references/page-templates.md`). Read it before writing any of them.

A Roadmap exists and the user says "create the roadmap" → confirm: "I found an existing Roadmap. Add a new iteration, or revisit the MVP scope?"

## Confluence structure

**Before you create, move or restructure a page, read `${CLAUDE_PLUGIN_ROOT}/skills/agile-5-roadmap/references/confluence-structure.md`**: where each page goes, the fixed `##` headings of every page type, one home per fact, size budgets, and what to do with a drifted page. Never create a page that already exists.

---

## INIT MODE

### Step I1 — Scan existing state

Find the project root folder; read the **PRD** in full and the **ADR** in full (especially **§11 Epic Breakdown Proposal**); check whether a Roadmap page already exists (→ ITERATION mode); search Jira for Epics already created.

**PRD or ADR missing / not approved → stop:** "The PRD and ADR must both be approved before defining the MVP scope. Please complete skills 2 and 4 first."

### Step I2 — Extract from PRD and ADR

From the PRD: business goals and KPIs (what success looks like), constraints (deadline, budget — the hard limits), and the out-of-scope list (already excluded from every iteration). From ADR §11: the Epic list with complexity estimates (raw material for scope), the dependencies between Epics (sequencing), and technical risks (what must be de-risked early).

List what you extracted before asking anything.

### Step I3 — Interview for MVP scope

MVP scope is a **tripartite decision** — PM proposes, stakeholders validate business value, Tech Lead validates feasibility. This skill prepares the proposal; it does not make the call.

Collect in **one** message: must-have Epics (the minimum that validates the core hypothesis); nice-to-have; clearly post-MVP; MVP success criteria (which PRD KPIs apply); deadline or target sprint count; iteration cadence; and who signs off before Epics go into Jira.

**Ask** when the ADR's Epic list has no complexity estimates (you cannot propose scope without them), when a dependency between two Epics is unclear, when the deadline is absent from the PRD constraints, or when the approval process is undefined. **Infer and flag** an XL Epic sitting in must-have ("this may risk the deadline — split or defer part of it?"), a dependency chain implied by the ADR data model, or a sprint count derived from a hard deadline. **Never infer silently.**

Lead with the inventory so the decisions are cheap to make:

```
I've read the PRD and ADR. Epic inventory from the ADR:

| Epic | Complexity | Key dependency |
|------|------------|----------------|

Constraints from PRD — Deadline: [date/TBD] · Budget: [amount/TBD]

Before I draft the Roadmap:
1. Which Epics are must-have for the MVP?
2. Which are nice-to-have (include if time allows)?
3. Which are clearly post-MVP?
4. [dependency / deadline question]

Already flagging: [Epic X] is XL — may be too large for the timeline. [Epic Y] depends on [Epic Z].
```

Wait for answers before writing anything to Confluence.

### Step I4 — Write the Roadmap index and the shared pages

Create, from the templates: `Roadmap — [Project]` (child of the root; `## Iterations` holds the MVP row and one row per known iteration, `## Progress` one `Not started` row per planned MVP sprint, `## Next step` → skill 6); `Parking Lot — [Project]` under the Roadmap, seeded with the post-MVP ideas from the interview; `Decision Log — [Project]` and `Working Agreements — [Project]` under the root with empty tables. The index holds no goal, success criteria or epic detail.

### Step I5 — Write the MVP page

Child of **the Roadmap page**, titled `MVP — [Project]`, from the MVP / Iteration template: Properties, Goal, Success criteria (the PRD KPIs that apply), Epics in scope (`Status` To Do until skill 6 creates them), and a `## Sprints` table with one `Not started` row per planned sprint. Sprint pages are created when each sprint is planned (skill 9, or a `Planned` skeleton from the IT7 deep-dive), not upfront.

### Step I6 — Publish the roadmap Artifact

See **Roadmap Artifact** below, then advise:

```
✅ Done:
- Roadmap index, Parking Lot, Decision Log and Working Agreements pages created
- MVP scope page created under Roadmap: [N] Epics, target [date/sprint]
- Roadmap artifact published: [url]
- [N] Epics deferred to Iteration 1, [N] ideas in the Parking Lot

⚠️ Still needed (human action required):
- Get MVP scope approved by: [stakeholders named in interview]
- Resolve open questions: [list]

👉 Next step — Skill 6: agile_6_create_epics (input: approved MVP scope page)
```

---

## ITERATION MODE

### Step IT1 — Scan existing state

Read the existing Roadmap index; read the latest retrospective (skill 15) if present; check the previous iteration's Epic statuses in Jira; re-read the PRD for the original goals and KPIs.

**No retrospective found → warn, do not stop:** "I couldn't find a retrospective for the previous iteration. Proceeding, but the iteration plan will lack feedback data — run skill 15 first if the retro isn't documented yet."

### Step IT2 — Extract iteration inputs

From the **retrospective**: what went well (reinforce), what to improve (process/scope adjustments), user feedback (may reprioritise), and completed-vs-not Epics (unfinished work carries over). From the **previous Iteration page and the Parking Lot page**: Epics already earmarked, and Parking Lot candidates. From the **Working Agreements**: the planning rules in force. From **Jira**: previous-iteration Epic statuses and any Epics created since the last update.

### Step IT3 — Interview for iteration scope

```
I've read the retrospective and current Roadmap.

Carried over: [Epic X] — not completed, [reason]
Available for Iteration [N]: [earmarked Epics] · [Parking Lot candidates]
User feedback themes from retro: [theme], [theme]

Before I update the Roadmap:
1. Prioritise carried-over Epics first, or can new Epics run in parallel?
2. Which parking-lot items are ready to pull in?
3. Has the success criteria changed based on MVP results?
4. [scope / capacity question]

Already flagging: [Epic too large given retro velocity] · [dependency blocking a proposed Epic]
```

### Step IT4 — Write the Iteration page

Child of the Roadmap page, titled `Iteration [N] — [Project]`, from the MVP / Iteration template. `## Feedback carried in` holds the 2–5 retro learnings that shaped the scope, each linked; carried-over epics appear in `## Epics in scope` with their reason; ideas promoted from the Parking Lot move to `## Scope changes` (and leave the Parking Lot). Sprint pages arrive with skill 9 or the IT7 deep-dive.

### Step IT5 — Update the Roadmap index

Never a second Roadmap, never iteration detail on it: the just-ended iteration's `## Iterations` row → `✅ Complete`, the new row added; `## Progress` collapses the closed iteration into one totals row and lists the new iteration's sprints; `## Next step` → skill 6; one `## Change history` row.

### Step IT6 — Refresh the Artifact and advise

Refresh the artifact (below), then:

```
✅ Done:
- Iteration [N] page created under Roadmap: [N] Epics, [N] carried over, [N] deferred
- Roadmap index updated: previous iteration complete, Iteration [N] row added
- Roadmap artifact refreshed (same URL): [url]

⚠️ Still needed (human action required):
- Approve the Iteration [N] scope page
- Resolve open questions: [list]

👉 Next step — Skill 6: agile_6_create_epics (input: approved Iteration [N] scope page)
```

If the operator wants per-sprint depth before approving ("explain sprint N", "what are the open questions?"), continue with IT7.

### Step IT7 — Sprint deep-dive loop (on request)

Per planned sprint, in INIT mode too: an explainer artifact, a decision interview, and each answer locked in the Decision Log. **Read `${CLAUDE_PLUGIN_ROOT}/skills/agile-5-roadmap/references/sprint-deep-dive.md` and follow it.**

### Step IT8 — Propagate to ADR + PRD (closing the loop)

Before handing off to skill 6, fold every locked decision back into the canonical pages:

- **ADR** (agile-4 page): a new or amended section per architecture-affecting decision — what was decided, why, what it supersedes (mark superseded designs as such, never delete them).
- **PRD** (agile-2 page): scope or user-visible behaviour changes, and KPI updates if the iteration moved them.
- **Decision Log**: keeps the decision *history*; ADR/PRD carry the resulting *state*, and each ADR section names the `D###` it came from.

**Confluence must be self-sufficient**: a reader with only the Confluence tree — no chat history, no artifacts — must be able to reconstruct every decision and its why. Artifacts are views; the pages are the record. Report the ADR/PRD page versions touched in the closing advise block.

---

## Roadmap Artifact (the published view)

The Roadmap index is also published as a **Claude Code Artifact** — a private, shareable web page that stakeholders can read without a Confluence seat, and that renders the progress rollup as an actual chart instead of a table of dashes.

**Confluence stays the source of truth. The artifact is a rendered view of it** — never edit the artifact instead of the page, and never let the two disagree: regenerate from the Confluence content every time.

**Owning the URL — this is what makes it idempotent.** The Roadmap page's `📊 Live roadmap:` line holds the artifact URL.
1. Read the Roadmap page and look for that line.
2. **Found** → regenerate the HTML and publish with `url:` set to it, so the existing artifact updates in place and the link stakeholders already have keeps working.
3. **Absent** → publish new, then write the returned URL into that line on the Roadmap page. Do this in the same run; an artifact whose URL is never recorded is orphaned and the next run publishes a duplicate.

**Building it:**
- **Load the `artifact-design` skill first** — required before writing the page — and the `dataviz` skill before writing any chart code.
- Write the HTML to a file, then publish it with the Artifact tool: stable `favicon` **🗺️** (never change it across redeploys — users find the tab by its icon), a `<title>` of `Roadmap — [Project Name]`, and a one-sentence `description`.
- **Self-contained**: a strict CSP blocks every external host, so inline all CSS and JS and embed any asset as a data URI. **Theme-aware** (light and dark). **Responsive** — tables scroll inside their own `overflow-x: auto` container so the page body never scrolls sideways.

**Content — the index, rendered:** the guiding principle; the iterations table with status pills; the per-sprint progress as a **velocity chart** (committed vs delivered, read from `## Progress` and, for closed iterations, from each Sprint page's Properties) plus a completion meter; the Parking Lot count with its link; and a footer linking back to the Confluence Roadmap and its pages, with the "last updated" date. Nothing the Roadmap page itself must not hold belongs here either.

**If the Artifact tool is unavailable**, skip it, say so in the `⚠️ Still needed` block, and continue — Confluence alone is a complete result.

---

## RESTRUCTURE MODE

A drifted tree is migrated to the canonical layout with nothing dropped. **Read `${CLAUDE_PLUGIN_ROOT}/skills/agile-5-roadmap/references/restructure.md` and follow it**: read every page in full, map each block to its home, present the plan with every contradiction and wait for approval before writing, archive, then prove no ticket key, decision id, link, number or date was lost.

## Resume logic

Re-read the Roadmap index and the relevant pages first — never assume prior state. INIT: create only what is missing, fill gaps only. ITERATION: the Iteration [N] page exists → fill its incomplete sections, never duplicate it. RESTRUCTURE: an archive copy dated today and a recorded plan mean a run is in progress — continue from the first page not yet rewritten. Always re-sync `## Iterations` and `## Progress` against the Iteration and Sprint pages, refresh the artifact at its existing URL, and report what changed versus what was already correct.
