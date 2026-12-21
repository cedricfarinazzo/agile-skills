# RESTRUCTURE mode

A tree that drifted — logs instead of state, one fact in many places, sprint sections in a page dozens of thousands of characters long, decisions under several id schemes — is migrated to the canonical layout. **Nothing is dropped**: every fact ends up in exactly one home, and every other place it appeared becomes a link.

### Step R1 — Read everything, in full

List every page under the project root (`getConfluenceContentDescendants` through `mcp__atlassian__executeRead`; older servers: `mcp__atlassian__getConfluencePageDescendants`) and read each planning page in full — Roadmap, MVP, every Iteration page, any Parking Lot, decision, rules or debt page — never a summary or an excerpt. A body too large for one result is saved to a file and read in chunks to the end. On Claude Code, one read-only subagent per large page may build its inventory in parallel. Also read the ADR's decision sections and the Retro and Closeout index pages: they are where facts the planning pages copied already live.

Per page, build an inventory: size, heading outline, and every **kind** of content with where it sits (status line, changelog, goal, velocity row, backlog, decision, lesson, rule, debt item, idea, link, tech note…).

### Step R2 — Map every block to its home

Write the destination map, one row per content block: `Source page · section | Content | Target page · section | Action`. Actions: **move** (the only copy), **merge** (several copies → one, the others become links), **link** (already owned elsewhere: Jira, Closeout, Retro, ADR), **history** (a changelog entry → a `## Change history` row, a goal refocus → the goal history table, a scope move → `## Scope changes`). Rules for the hard cases:

- **Sprint sections** become Sprint pages; two backlog tables of one sprint merge into one table (union of columns, rank kept).
- **Decisions** keep the ids they are cited by: an existing `D<n>` keeps its number (`D13` → `D013`, never renumbered — Jira, the ADR and other pages cite it). A decision from another scheme (`⑲`, `㊹a`) takes the number its sequence implies when that slot is free (①–⑫ → D001–D012 before D13), else the next free number, and keeps the legacy id as its Alias. An unnumbered decision gets the next free id and its Source says it had none; an amendment appended to an older decision becomes its own entry pointing at it. A gap in a sequence is listed, and filled from the ADR when it holds the text.
- **Mixed lists** (a parking lot holding ideas, debt, conventions, operator rules, CI gotchas) split by kind: ideas → Parking Lot, rules and conventions → Working Agreements, debt → Debt Register, a fact about a ticket → the ticket. Instructions addressed to agents go to the consumer repo's `CLAUDE.md/AGENTS.md` as a proposed diff; feedback on these skills goes in the report.
- **Contradictions** (two values for one figure or date) are listed with both values and their sources; the authoritative source wins — Jira for tickets, points and sprint dates, the Closeout for verdicts, the Retro for lessons, the Decision Log for decisions — and the losing value is recorded in the target page's `## Notes`. Never pick silently.
- Content that fits no heading goes to the nearest page's `## Notes`. Nothing is left behind because it was hard to place.

### Step R3 — Present the plan, decide, then wait

One message, with all of: the pages to create, rewrite and move (size before → after); the destination map summary per source page, covering every kind of content in its inventory — status-line changelogs and history logs included (→ `## Change history` rows), so nothing is left unmapped; the decision id map (kept ids, new ids, aliases, gaps); every contradiction with both values, their sources, the value that wins and where the other is recorded; how each source page is archived (copy, or recorded version when too large); and the R5 check that will prove no ticket key, decision id, link, number or date was lost. Then the decisions needed — each as a question with 2–4 options, one marked `(Recommended)` (ask-user-question tool if available). **Write nothing until the user approves the plan.**

### Step R4 — Snapshot, then write in dependency order

Record every source page's current version number in the plan (Confluence keeps that version), and copy each source body to `Extras / Archive — <title> (pre-restructure <date>)`; a body too large for the integration to write stays archived by its recorded version alone, and the plan says so. Then write: Decision Log and range pages → MVP / Iteration pages (creating the missing ones) → Sprint pages under them → Parking Lot, Working Agreements, Debt Register → the Roadmap index last. Rewrite existing pages in place (their ids and inbound links survive); create the new ones under the parent the tree names. Each write carries a version message and one `## Change history` row (`Restructured to the canonical layout`).

### Step R5 — Prove nothing was lost

Per source page, extract its operative tokens from the body saved in R1 — ticket keys, decision ids and aliases, page ids and URLs, numbers with units, dates — and check each appears somewhere in the new set (a script over the saved bodies, not a reading). Every missing token is either restored or listed with the reason it was intentionally merged. A restructure with an unexplained missing token is not done.

### Step R6 — Sync the index and report

Recompute the Roadmap's `## Iterations` and `## Progress` from the Iteration and Sprint pages, check every page against its budget, refresh the artifact, then advise: pages created / rewritten / archived, sizes before → after, the decision id map, contradictions and how each was resolved, the token check (`N/N found`), and any proposed `CLAUDE.md/AGENTS.md` diff.
