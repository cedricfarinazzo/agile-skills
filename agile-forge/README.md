# <img src=".claude-plugin/icon.svg" width="40" alt="" align="top"> agile-forge

Runs the agile loop on a repository hosted on **Forgejo or Gitea**. The build, review, merge and drain skills are written with GitHub's `gh`; this plugin adds `agile-forge`, which takes the same arguments and talks to your server.

Part of [agile-skills](../README.md). Not needed for GitHub.

## Set up

```bash
/plugin install agile-forge@agile-skills
```

1. Create an access token on your server, with write access to repositories and issues.
2. Set two variables in the environment Claude Code starts from:

   | Variable | Value |
   |---|---|
   | `FORGE_URL` | `https://forge.example.com`, the host of your `origin` remote |
   | `FORGE_TOKEN` | the token |

3. Add the host to the repository's `CLAUDE.md` or `AGENTS.md`, under `## Skill configuration`:

   ```
   - forge: forgejo
   ```

4. Check it: `agile-forge auth status`.

Needs `python3`, `git` and `jq`.

**The token.** `agile-forge` reads `FORGE_TOKEN` from the environment, sends it only to `FORGE_URL`, over https and never across a redirect, and never prints it. `agile-mods` carries a copy of the same program for its guards. Use a token limited to what the loop needs.

## How it fits

- **The skills do not change.** With `forge: forgejo` they run every `gh` command as `agile-forge`.
- **The guards work too.** [agile-mods](../agile-mods/README.md) reads `agile-forge` as it reads `gh`, and asks your server for the head, the CI runs and the files before a merge.
- **On a GitHub repository** `agile-forge` runs `gh`.

Commands, and what differs from GitHub: [`skills/forge/SKILL.md`](skills/forge/SKILL.md).

## Codex

Codex does not put a plugin's `bin/` on the PATH. Add `agile-forge/bin` to yours, or link `agile-forge` into a folder that is on it.
