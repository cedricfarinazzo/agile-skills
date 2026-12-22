---
name: implement-monitor
description: "Sub-skill of agile-10-implement. Monitor a pre-merge PR and rework it: process new review comments, diagnose + fix failing status checks, rebase on conflicts. Idempotent via the 🤖 rework marker. Not user-invoked."
user-invocable: false
---

# implement_monitor

**On Codex:** run inline under the calling orchestrator, never dispatching an agent; same gates and receipt.

**On a Forgejo or Gitea repository** (`forge: forgejo` in the Skill configuration): run every `gh` command below as `agile-forge`, same arguments. It comes with the `agile-forge` plugin; without it, stop and say so.

## Purpose

PR monitoring + rework for `agile-10-implement`, applied to the pre-merge PR. Invoked per ticket whose PR is open — just-built, or from the rework queue.

**Always sequential, in both modes.** Rework touches the shared Docker stack, so under `concurrency>1` this phase is the serial tail: the Phase-1 build fans out across worktrees (stack-free only), then its PRs are monitored one at a time holding the stack. This is where the deferred stack-bound tiers actually run — a red integration/e2e check from CI is reproduced and fixed here, never re-pushed in the hope CI flips.

**Never prompt the user.** Decide and document what is reversible, flagged for the reviewer. A *critical* decision (irreversible or high-blast-radius and not derivable from the ADR, PRD or Specs) → return `critical`; the orchestrator parks that ticket and asks.

Check three things and act.

**1. New review comments.** `gh pr view <N> --json reviews,comments` plus `gh api` for review threads, filtered to comments newer than the last `🤖 agile:phase=rework` marker — that filter is the idempotency. For each new actionable comment: fix, commit, push, reply to the thread.

**2. Failing status checks.** Poll `statusCheckRollup`; on `FAILURE`/`UNSTABLE` run the flake-vs-regression diagnosis before any rerun — never blind-rerun.

- **Find the real failure line** (test name, assertion, exception), not the job's teardown; `--log-failed` often shows only cleanup, so fetch the full log. Re-run at error level when warnings hide the one error. A SKIPPED job points back to the gate that failed.
- **"Pre-existing", "unrelated", "environment" or "tooling drift" needs base-branch proof:** the same command on the base branch, both exit codes, and the tool's config and lockfiles compared. A diff can break files it never edited.
- **Compare with sibling PRs and recent base runs.** Green on siblings and red only here is a regression this PR introduced, even in a test you did not write. Red on unrelated base commits too is infrastructure.
- **Reachability beats repeat count.** If the code the test exercises is byte-identical to a base where it is green, the diff is not the cause: look at load and timing, and retry it alone. Otherwise check a test file this PR adds that is collected before the failing one (`<runner> <new-test> <failing-test>`).
- Real failure → fix and push. Confirmed flake → `gh run rerun --failed`.

**3. Merge conflicts / staleness.** `mergeStateStatus` `DIRTY`/`BEHIND` → refresh the base without switching to it (`git fetch origin <base>`), then `git merge --no-ff origin/<base>` on the ticket's branch, resolve, lint-after-rebase, push. (`git merge --continue` rejects `--no-edit` — use `GIT_EDITOR=true`.) Do not `git checkout <base>` first: inside the ticket's worktree that fails outright — the shared checkout already holds the base branch, and git refuses to check one branch out in two worktrees. `git fetch` + `origin/<base>` needs no checkout and is correct in both modes.

**Checks still running → return, do not wait.** Under dispatch (`build-monitor`), handle what is actionable now, then return the handoff receipt (`waiting: <run id>`, `resume_at`); the orchestrator watches that run and dispatches a fresh monitor with its result. Read state by run id, not PR head (`gh run view <id> --json status,conclusion,headSha,jobs`).

**Best-effort within the run:** handle whatever comments, check results, and conflicts exist now. Do not block indefinitely on a human reviewer — once the current state is handled, record status and return; a later re-run picks up new comments via the marker filter.

Fixes that touch code follow `implement-code`'s rules (the ADR is law, every AC tested, suites green before push). Because this phase holds the stack it runs the full gate before pushing — lint + unit + integration, and e2e / fresh-DB migration where relevant, including the tiers a concurrent build deferred. A critical decision surfacing during rework is escalated to the orchestrator, never guessed.

## Waiting on CI

Background completions wake only the top-level session. A dispatched agent (or a skill inline inside one) ends when its turn ends, so nothing can wake it.

- **Top level:** one Bash `run_in_background: true` wait per run id, with `timeout` above the run's usual duration (not the 600 s foreground cap); keep working until notified. One wake per run: no `sleep` loop, no short wait re-issued on expiry. Have the command print everything the next step needs (conclusion, head sha, names of failed jobs), so the notification is read once, inside the call that acts on it, never in a standalone `cat` of the output file. Right after a push the run may not exist yet: resolve the id inside the same background command, never in a foreground poll.

  ```bash
  V='{status,conclusion,headSha,failed:[.jobs[]|select(.conclusion=="failure")|.name]}'
  # known run id
  gh run watch <run-id> --exit-status --interval 30 >/dev/null 2>&1; gh run view <run-id> --json status,conclusion,headSha,jobs --jq "$V"
  # right after a push: find the run for the head sha, then watch it
  for i in $(seq 60); do ID=$(gh run list --branch <branch> --json databaseId,headSha --jq '.[]|select(.headSha=="<sha>")|.databaseId' | head -1); [ -n "$ID" ] && break; sleep 5; done; [ -n "$ID" ] || { echo "no run for <sha>"; exit 1; }
  gh run watch "$ID" --exit-status --interval 30 >/dev/null 2>&1; gh run view "$ID" --json status,conclusion,headSha,jobs --jq "$V"
  ```
- **Dispatched:** never background a wait, `sleep N; cat <output>`, or loop on another wait's output. Right after a push there may be no run id yet: do not `sleep` and re-list, hand off `waiting: ci-on <head sha> <branch>` and let the top level resolve it. Do what does not need the result, then end with a handoff: `waiting: <run id>` (or `ci-on`), `resume_at: <step>`, and the state later steps need (PR, branch, worktree path, reviewed sha, round, unposted findings). The top level watches the run, then dispatches a fresh agent with the handoff and `ci: <run id> <conclusion> <head sha>`; it starts at `resume_at`, trusts earlier steps' markers and receipts, and reads only what remaining steps use. Never resume the paused agent: subagent caches last 5 minutes, so resuming re-writes its whole context.
- **Fallback, no background notifications or no dispatch (e.g. Codex):** one bounded foreground wait, re-issued on timeout. Stay under the 600 s Bash cap (a capped call moves to the background and keeps polling) and the 5-minute cache:

  ```bash
  timeout 270 gh run watch <run-id> --exit-status --interval 30 >/dev/null 2>&1; echo "exit=$?"   # exit=124 → re-issue
  ```

## Marker (exact format)

Post via `mcp__atlassian__addOrEditJiraIssueComment` (older servers: `mcp__atlassian__addCommentToJiraIssue`), `contentFormat="markdown"`. It begins with the literal HTML comment: resume detection greps for it. Never delete a prior marker.

```
🤖 <!-- agile:phase=rework --> **rework — agile-10-implement — <YYYY-MM-DD>**
<phase content>
```
