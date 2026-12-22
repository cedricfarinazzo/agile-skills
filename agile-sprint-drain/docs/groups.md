# Ticket groups

[← agile-sprint-drain](../README.md)

With `dispatch=session` (the default) the drain builds **groups** of related tickets: one branch, one review, one pull request, one merge. `grouping=off` gives every ticket its own.

## Why

Measured on one real sprint, where 40 tickets shipped in 13 grouped PRs and 4 large tickets shipped alone:

| | Grouped | Alone |
|---|---|---|
| CI runs per PR | 3.4 | 3.5 |
| CI runs per ticket | 1.1 | 3.5 |
| Agent cost per story point | $1.31 | $1.91 ($1.52 without the dearest PR) |

A PR costs about the same CI whatever it holds. The same sprint also showed two things to fix, which the method now does:

- **Half the CI minutes were wasted.** 24 of 58 runs were cancelled, mostly by review fixes pushed while CI ran. The branch is now reviewed **before** the PR opens.
- **Sessions grew too long.** Three quarters of the build cost was spent above 300,000 tokens of context. A group is now built in legs of about 8 points, each in a fresh session. Replaying the sprint's sessions with that split puts the saving near 13% of the build cost; that figure is a model, not a measurement.

## Which tickets go together

A `pr-<slug>` label decides; `agile-9-sprint-planning` proposes them. Without a label the drain judges the next tickets itself.

| Together | Alone |
|---|---|
| Same files or module | Needs its own approval or decision |
| One blocks the other | May need to be rolled back alone |
| Parts of one feature | Uncertain approach, or urgent |
| Small fixes in one area, same tests | 13 points or more |

At most 5 tickets, 20 points and about 80 changed files, because the review reads every file in full. In doubt it keeps them apart.

## From tickets to merge

```mermaid
flowchart LR
  j["judge<br/>groups"] --> b1["build<br/>leg 1"] --> b2["build<br/>leg 2"] --> r["review<br/>and fix"] --> d["read<br/>the fix"] --> pr["open PR<br/>CI runs"] --> m["merge, each<br/>ticket Done"]
```

Quality is kept per ticket: own commits, own criteria and tests, own Jira trail, own section in the PR and in the review. A session never reviews code it wrote, fixes included.

**A stuck ticket leaves the group** and the others ship. A PR that is green, reviewed and waits only for your approval does not take a slot, up to three.
