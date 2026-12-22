# The cleanup train: what the three refactor skills share

Read with the skill that sent you here: it names the frozen side, the ticket order and its own drain rules.

## Ledger

The report carries one durable row per candidate: `ID`, the behavior or claim to preserve, evidence, canonical owner, pins, frozen side, validation command, dependency, status. Status is exactly `Proposed`, `Approved`, `In progress`, `Blocked`, `Superseded`, `Done`, or `Rejected` (with a one-line reason). A row that independently protects something real is `Deliberate — do not fix`, with why, so the next audit does not relitigate it. A weak or uneconomic candidate is `Rejected`, never a ticket padded into the train.

**Every count is a measurement with a date.** Record it with the command that produced it and the commit it was taken at (`47 call sites, rg -c … at abc1234`). Tickets state the property and that command, never the bare number: the train changes the tree the number described.

## Tickets

One ticket = one PR, linking the report and listing its out-of-scope items. It is executable with no audit-session context: the behavior or claim preserved, exact in-scope and tempting-but-out-of-scope paths, the owner after the change, the frozen side, pins, repo-native commands with expected results, and STOP conditions (drift, a new pin, an edit on the frozen side, a failed verification). It ends with a **prevention decision**: `Guard added`, `Ownership recorded`, or `No guard justified`. Add a guard only when it is the cheapest independent proof, never a brittle source grep.

The frozen side's diff is **empty** in every PR, checked by diffing those paths, except where the skill sanctions an edit in advance.

## Drain

- One branch per ticket off current main; isolated worktrees when parallel.
- **Re-verify at the merged state.** Each merged car moves what the next ticket cites: locate by content, never by line number, and re-derive every count and baseline on the car's own branch point with the recorded command. A claim that no longer holds is reported on the ticket before implementing, never skipped silently or applied blindly.
- **Reconcile the ledger before every car.** Independently fixed work → `Superseded`; drifted evidence → refreshed; a resolved problem that came back → `Possible regression`, not a duplicate. Then drain all remaining `Approved` work without pausing.
- **Use the project's normal pipeline** (`agile-10-implement` / `agile-11-merge-train` where installed), so every car carries the same markers, reviews and postmortem as any other ticket.
- Merge only on a green CI run you verified; sequential merges; rebase the next branch when file sets intersect. Two identical CI failures are a diagnosis, not a rerun.

## Work discovered mid-phase — finish this ticket's own work; file what is separate

Every phase discovers work its ticket did not plan for. Two decisions, in order, and neither of them is "leave it in a comment":

**1. Does it belong to this ticket?** It does when the change is incomplete, incorrect or inconsistent without it: the ACs, tests and docs for what it changes, a missed call site, a defect or flake its own change exposes, cleanup beside code it edits. Do it here, even when the PR grows. **Filing a follow-up to avoid work is not an option**; "it is more work" and "it touches more files" are not reasons. Test: would a reviewer accept this ticket as done without it? If not, it is this ticket's work.

**2. Otherwise file it.** Separate work (its own design decision or risk, a different area, independent value) gets a ticket. One ticket per separate piece; never split this ticket's own remainder into several small ones. Write it ready to build, with at least two falsifiable acceptance criteria and a Definition of Done: `implement-validate` sends a ticket without them back as Needs Info.

**Which backlog?**
- **The current sprint** — it blocks the sprint goal, it is a must-have, or a human asked for it.
- **The product backlog** — everything else, and this is the default. Pulling work into a running sprint is a scope change, not a convenience.

**Point it at creation.** A ticket minted mid-phase never passes back through the refinement skill, so if it is not sized here it is never sized at all, and the sprint's velocity figure silently stops describing the work delivered. Use the project's normal estimation scale; if it truly cannot be sized yet, label it `unsized` with a one-line reason rather than leaving the field empty by default.
