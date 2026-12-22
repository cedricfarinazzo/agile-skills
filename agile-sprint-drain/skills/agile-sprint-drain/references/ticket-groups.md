# Ticket groups: several tickets, one pull request

Used by `dispatch=session` unless `grouping=off`. The unit of work is a **group**: one to five tickets sharing one branch, one worktree, one review, one pull request and one merge. A ticket that fits no group is a group of one and follows the same steps.

Why: a pull request takes about the same number of CI runs whether it holds one ticket or five, and tickets that touch the same code share most of their reading. Two things waste that gain, and the steps below avoid them: review fixes pushed while CI runs, which cancel it, and one session whose context grows through the whole group.

## 1. Form the groups

At the start, and again only when no ready group is left for a free slot. Judge the next ten or so tickets in board order, not the whole sprint. Read each one's summary, description, criteria, points, labels, components and links, and grep lightly for the files it will change.

**A `pr-<slug>` label set at planning is the group.** Keep it as it is. If it breaks a limit below or a member is not eligible, say so and build the members that are.

**Otherwise put tickets together when at least one of these holds:**
- they will change the same files or module;
- one blocks the other, so apart the second would wait for a merge;
- they are parts of one feature: the same screen, endpoint or table;
- they are small fixes (3 points or less) in one area, proven by the same tests.

**Keep a ticket on its own when any of these holds:**
- it needs a person's approval or decision that the others do not: it would hold them all back;
- it may have to be rolled back alone: a destructive migration, auth or permissions, a risky dependency upgrade;
- its approach is uncertain, or it is urgent and the others are slow;
- the only thing it shares with the others is being small or next on the board.

**Limits:** `group-max-tickets` (default 5), `group-max-points` (default 20), and about 80 changed files, because a review must read every one in full. A ticket of 13 points or more goes alone, or with one small ticket it blocks or needs. **In doubt, separate:** a wrong split costs one CI run, a wrong group can hold back four finished tickets.

**A group is ready** when every blocker outside it is `Done` and merged. A link between two members only orders their commits.

**Order the members:** blockers first, then shared groundwork, then the rest with the most independent last, so the tail can be cut off if it gets stuck.

Write each group to `<state-dir>/groups.md`: slug, keys in order, points, the reason in one line, the files expected to change. Keep its state there too (`building leg 2`, `built <sha>`, `reviewed <sha>`, `PR #n`), and on a resume check it against the branch and the markers: a pushed branch with no pull request is waiting for section 3, not for `implement-pr`. Later passes read that file and do not judge again. Print the groups in the first banner; ask nobody.

## 2. Build, in legs

One worktree and branch per group (`parallel-sessions.md`), named after the first ticket. Split the members into **legs of about 8 points**, whole tickets only; each leg is a fresh `build-session`, one after the other. Most groups need one or two. A long session re-sends its whole context on every call, so a fresh one is cheaper even after re-reading.

The prompt carries `concurrency=0`, `group:` with every key in order, `leg:` with the keys of this session, the path of this file, and the group's notes file. The session:

1. Takes its tickets **one at a time**: reads what the next ticket needs when it starts it, not everything up front. Per ticket it runs validate, plan, implement and the self-review, moves the ticket to In Progress, and posts each marker on that ticket. The self-review reads that ticket's own commits and posts its verdict to Jira only.
2. Gives each ticket its own commits, naming its key. One ticket's criteria are proven before the next one starts.
3. Appends to `<state-dir>/groups/<slug>-notes.md` what the next reader would otherwise look for again: the files that matter, helpers added, commands that work, traps. At most 40 lines. A later leg reads it first.
4. Pushes the branch after each ticket and **opens no pull request**. If a branch push alone starts CI in this repo, it leaves the commits in the worktree and pushes once, at the end of the last leg.
5. The last leg also merges the current base, runs the mode's full gate once on the whole branch, and writes the pull request body to `<state-dir>/groups/<slug>-pr.md`: one section per ticket with its criteria and the test that proves each.

It returns one line per ticket, the branch and the head sha.

## 3. Review before the pull request opens

Dispatch a fresh `merge-session` with `review: <branch> <head sha>`, the keys, the body file, the worktree and this file. It reviews the branch as in 3b (`merge-review-pr`, every changed file in full, every criterion of every ticket, findings listed per ticket), then fixes as in 3c and pushes.

- **Nothing to fix** → it opens the pull request (below).
- **It pushed a fix** → a second fresh `merge-session` reads that delta, since no session reviews its own code. It fixes only what is Critical, then opens the pull request.

**Opening it:** merge the base if it moved, then `implement-pr` with the body file. The title names every key. All members move to In Review, each with its `pr` marker. Return `waiting: ci-on <sha> <branch>`.

## 4. CI and merge

CI now runs on code that has already been reviewed, so one run is the normal case.

- **Red** → a fresh `merge-session` with `ci: <run id> failure <head sha>` finds every cause in that run and fixes them in **one** push.
- **Green** → a fresh `merge-session` with the pull request number reads any commit no other session has read, then merges (3f) and does 3g **for each ticket**: its own postmortem comment, its own transition to Done.

## 5. When one ticket gets stuck

It must not hold back the others.

- **Not started, or its commits can go cleanly:** take it out of the group (revert its commits, never rewrite pushed history), note why on the ticket, and ship the rest. It goes back to the queue as a group of one.
- **A later member needs it:** those leave with it.
- **It is the groundwork of the whole group:** the group is parked, as a single ticket would be.
- **Members marked to land together** (one without the other breaks users) leave or stay together.

A critical decision parks its ticket the same way. After two failed CI fix pushes caused by the same member, take it out.

## 6. Slots

`concurrency=N` counts groups: started and not merged. A pull request that is green, reviewed and waits **only for a person's approval** gives its slot back, up to three of them; at three, no new group starts until one is merged.
