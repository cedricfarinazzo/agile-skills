# Dispatch modes

[← agile-sprint-drain](../README.md)

## `dispatch=session` (default)

The drain dispatches two kinds of agent.

| Agent | Model / effort | Runs |
|---|---|---|
| `build-session` | opus / low | One leg of a [ticket group](groups.md) (about 8 points), all phases inline, prompt cache shared across them. Build and merge sessions together never exceed `concurrency`. Runs `agile-10-implement` with `concurrency=0` and returns with the branch pushed, without waiting on CI |
| `merge-session` | sonnet / medium | One merge pass in a fresh context that never saw the authoring, so review stays independent. Runs `agile-11-merge-train` with `concurrency=0`. Dispatched only when a PR is actionable |

While every PR is still in CI, the drain watches each run in the background itself rather than paying a session to poll.

A session that reaches a CI wait ends with a handoff (`waiting: <run id>`, `resume_at`). The drain dispatches a **fresh** session from it once the run finishes. Sessions are never resumed, because subagent caches last 5 minutes. Dispatch depth stays 1: session agents never dispatch.

- `context.md` is resolved once and handed down by path; sessions never re-discover config or re-list the sprint.
- A failed CI run goes to a fresh `merge-session` as `ci: <run id> failure <head sha>`; the drain reads no job list or logs itself.
- Right after a push there may be no run id yet; the drain resolves `waiting: ci-on <head sha> <branch>` itself in one background command.
- Build and merge are never the same agent, and a session is never reused.

### Parallel builds

With `concurrency` above 1 (the default is 2), each build session works in its own git worktree and runs lint, unit tests, type checks and migration linearity. Integration, e2e and the fresh-database migration run in CI on the PR. Two tickets build together only when neither blocks the other, they do not clearly change the same files, and at most one adds a migration. The merge session runs beside a build, one PR at a time, and counts toward the limit: at 2, that is two builds, or one build and one merge review.

Builds go one at a time, with the full gate run locally, when CI does not run integration and e2e on pull requests, when unit tests need the Docker stack, or when worktrees are unavailable. The drain says so.

## `dispatch=phase`

The drain invokes both orchestrators **inline via the Skill tool**. The phases run in named agents one layer down (validate + plan, code + PR, self-review; then update, review, postmortem). You get per-phase tool-grant enforcement, parallel builds under `concurrency=N`, and an independent build-side review.

## Trade-off

`session` reuses cached reads (ticket, ADR, plan, touched files) across a ticket's phases instead of re-reading them cold in every phase agent. It gives up:

- per-phase tool-grant enforcement;
- an independent build-side review: `implement-review` becomes a self-check, and the merge session's review is the independent gate.
