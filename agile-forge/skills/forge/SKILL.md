---
name: forge
description: "Pull requests, CI runs, logs, labels, reviews and merges on a repository hosted on Forgejo or Gitea, with gh's own arguments through the agile-forge command. Triggers: forgejo, gitea, agile-forge pr, agile-forge run, gh on forgejo. Not for repositories on GitHub: use gh."
---

# forge

`agile-forge` is `gh` for a Forgejo or Gitea server. It takes the same arguments, prints the same JSON fields and uses the same exit codes for the commands listed below. On any other repository it runs `gh`, so it is always safe to write.

**When a skill gives a gh command and the repository is on such a server, run it as `agile-forge` with the same arguments.** `agile-forge host` prints `forgejo` or `github`. Command not found → `${CLAUDE_PLUGIN_ROOT}/bin/agile-forge`.

## Setup

- `FORGE_URL`: the server's address, the same host as the `origin` remote. `FORGE_TOKEN`: an access token with write access to repositories and issues. A person sets both in the environment; never write the token in a file, an argument or a remote address, and never print it.
- `agile-forge auth status` checks them. `--jq` needs `jq`.

## Commands

| Group | Commands |
|---|---|
| Pull requests | `pr list`, `view`, `diff`, `create`, `edit`, `comment`, `review`, `checks`, `checkout`, `ready`, `close`, `merge` |
| Workflow runs | `run list`, `view` (`--log`, `--log-failed`, `--job`), `watch`, `rerun` (`--failed`), `cancel` |
| Others | `label list`, `create`, `delete`; `repo view`; `auth status`; `api <REST path>` |

An option or field it does not support is an error that names it, never ignored.

## Differences to know

- **A draft** is a title starting with `WIP:`. `--draft` and `pr ready` handle it.
- **Check names** read `<workflow> / <job> (<event>)`.
- **`headBranch` of a run** started by a pull request is `#<number>`. `run list --branch` and `--commit` find it.
- **`reviewDecision`** is `APPROVED` only for a review of the current head that still stands. An approval of an older head does not count.
- **`pr merge --match-head-commit <sha>`** is checked before the call and again by the server.
- **`pr merge` deletes the branch on the server** when the repository is set to delete branches after a merge, or with `--delete-branch`. The setting leaves a fork's branch alone. The local branch always stays.
- **`api`** has REST only, no GraphQL. It writes comments, reviews and labels, nothing else.
- **There is no reply to a review thread.** Answer with `pr comment`, quoting the line.
- **A workflow the server cannot parse** shows as one failed check with no job. Look at the file first.
- **`actions/checkout@v7`** and other short action names come from the server's own default, not from GitHub.
