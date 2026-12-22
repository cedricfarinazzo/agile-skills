# Maintaining the marketplace

Detail that only some changes need. The rules every change follows are in [CLAUDE.md](../CLAUDE.md); the workflow and checks are in [CONTRIBUTING.md](../CONTRIBUTING.md).

## READMEs and pictures

**README conventions (the agile-mods docs pattern).** A plugin README is an overview of about 80 lines: one sentence on what it does, `Part of` + what it needs, a **What you get** table (skill, what it produces, trigger phrases copied from the SKILL.md description, which stays the routing source), one flow diagram, install, then where the plugin has any: a configuration table with defaults and what it asks you; links; **Where it fits**. Anything longer, and every rule a maintainer would need, moves to `<plugin>/docs/` (one page per topic, a `← <plugin>` back link, exact rules in `reference.md`). Write for the person running the skill: the action to take, not the mechanism. Flows are mermaid, or one of the three pictures in root `docs/img/`, which `bun docs/img/generate.ts` draws. **Change a flow they show (the cycle, the drain banners, 3a–3g) and redraw them in the same change.** Before dropping a line from a README, diff its operative tokens (commands, flags, config keys, `mcp__*` names, markers, trigger phrases) per file.

## agile-mods

**`agile-mods`** — Claude Mods (on by default from Claude Code 2.1.287; no flag): TypeScript in `hooks/`, no skills or agents; one user-facing page per mod in `agile-mods/docs/`, linked from its README, with the exact rules and the disclosure of every command the mod runs in `docs/reference.md`; the console pictures in `agile-mods/docs/img/` are drawn from the views by `cd agile-mods && bun docs/img/generate.ts`. The `/agile-board` console pane (board, flow, cost, wip, drain, guards, links tabs), a status-line entry and an alert row; guards that enforce rules this file and the skills state in prose (tool grants, the 3f pinned-head, green-CI and reviewed-files gates, no push to main or force push in the loop, the fix-round cap on an open PR, counted per reviewed head, the per-ticket cost cap `ticketBudgetUsd`), each set to enforce, warn or off by a `userConfig` option that a repo's CLAUDE.md/AGENTS.md can only tighten, with a one-time bypass of the 3f gates, the cap or a ticket's cost cap that only a person grants from the Guards tab; `/receipts`; retro counts, and a per-ticket Cost tab. Board and guards read gh, git and the Jira MCP themselves, never the model's answers or receipts. **A mod guard mirrors a prose rule: change the rule (a grant, a receipt field, how `merge-review-pr` reads files at the reviewed sha or a delta after a fix, the 3f `gh pr merge --match-head-commit` command, the fix-round cap and what counts as a round, the ticket's BUDGET stop) and update `agile-mods/hooks/state/` in the same change.** Engine limits: one hooks module (`register.tsx` owns every hook and passes a `Host` to the others), one unmatched hook per event, `$` only in that file. Keep logic and views in `hooks/state/` and run `cd agile-mods && bun test`, `claude plugin test ./agile-mods` and `claude plugin validate ./agile-mods`. Claude-only: no `.codex-plugin`, no `.agents/plugins/marketplace.json` entry. **Its locked decisions (who counts as a reviewer, output-verified reads, what a fix round is, tighten-only repo config, person-only bypass and reset) and its engine-test gotchas live in `agile-mods/hooks/CLAUDE.md`: read it before changing a guard.**

## The Roadmap Artifact

The Roadmap index is **also published as a Claude Code Artifact** — a private, shareable page for stakeholders without a Confluence seat, rendering the progress rollup as a real velocity chart. **Confluence stays the source of truth; the artifact is regenerated from it**, never edited in its place.

Identity is a `📊 Live roadmap:` line on the Roadmap page holding the URL. A refresher **reads that URL and republishes with `url:` set to it** so the existing link keeps working; when the line is absent it publishes new **and writes the URL back in the same run**, or the next run mints a duplicate.

- Writers: `agile-5-roadmap` owns the format and publishes/refreshes; `agile-9-sprint-planning` refreshes after the rollup row lands; `agile-15-retro` refreshes at sprint close.
- Constraints: load `artifact-design` before writing the page (and `dataviz` before chart code); keep the `🗺️` favicon stable across redeploys; self-contained (a strict CSP blocks all external hosts), theme-aware, wide content scrolling only inside its own container.
- **Graceful skip** — no Artifact tool available → note it under `⚠️ Still needed` and continue. Confluence alone is a complete result.

**RULE — a skill that writes the Roadmap index must also refresh the artifact**, or the published view silently lags the page it mirrors.

## Plugin directory

**Anthropic plugin directory submission.** The directory scans only files inside the submitted repo, so it rejects `git-subdir`, `github`, `url`, and `npm` sources (`EXTERNAL_SOURCE_NOT_ALLOWED`), and it warns on a missing marketplace `description` (`MARKETPLACE_DESCRIPTION_MISSING`). Run `claude plugin validate .` and `claude plugin validate <plugin>` before committing a manifest change; both must pass with no warning. CI (`.github/workflows/validate.yml`) runs both on every PR, for every plugin `marketplace.json` lists, and fails on a warning; the validator needs no login. The same workflow runs `bun test` in `agile-mods`, and the Agent Skills reference validator (`skills-ref`, via `uvx`, pinned) on every skill, which catches frontmatter `claude plugin validate` lets through (bad YAML, name ≠ folder, unknown fields); its one ignored error is `user-invocable`, which the open spec does not list.

The directory also holds two things for review. Avoid both:

- **No credential read from the installer's machine** (`MCP_FORWARDS_CREDENTIAL_ENV`). A skill, script, or agent must not read a token from env vars or files and send it to a host. Reach Jira and Confluence through the Atlassian MCP tools, which own authentication; bundled scripts stay offline and take their input as files. If a plugin truly needs a secret, declare it as a `userConfig` option with `sensitive: true` and reference it as `${user_config.KEY}`. The scanner also matches on names: in bundled scripts, don't name variables with `KEY`, `TOKEN`, `SECRET`, or `PASS` unless they hold one. It can still flag a false positive (for example the review verdict `pass` read as a password next to the manifest's GitHub URL); explain it in the submission instead of changing the code. `agile-forge` and `agile-mods` do read `FORGE_TOKEN` (the exception in CONTRIBUTING.md), so a submission of either must say so and can be held for it.
- **Every plugin has an icon** (`ICON_MISSING`): a square SVG of at least 128px at `<plugin>/.claude-plugin/icon.svg`, drawn by `python3 docs/img/generate-icons.py` (edit the shape there, not the SVG, and rerun).

- Submission guide: https://claude.com/blog/build-plugins-for-claude
- Marketplace file reference: https://code.claude.com/docs/en/plugins/marketplace-reference#marketplace-file
- Directory policy: https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy
- Plugin manifest reference (`userConfig`, `${user_config.KEY}`): https://code.claude.com/docs/en/plugins-reference#user-configuration
