# agile-mods: decisions and gotchas

Read before changing a guard (this folder, `../tests/`, `../docs/`). The root `CLAUDE.md` covers the engine limits and the mirror rule (a guard mirrors a skill's prose: change both in one commit). The exact rules users see are in `../docs/reference.md`; keep it in step with the code.

## Locked decisions

Don't reopen these without the maintainer.

**Trust**
- A guard never takes the model's word. It checks GitHub, git and the engine at the moment of the call. A receipt, a banner or a report line never turns a guard on, off or green.
- A call a guard covers is found by its words (`ghCommandsOf`, `gitCommandsOf`), never one spelling: `gh pr merge --squash 42` is the same merge as `gh pr merge 42 --squash`. A merge that names no PR number is refused, not let through.
- `agile-forge` takes `gh`'s arguments: every pattern that looks for the program `gh` names both. Never rewrite one into the other: a branch or a path can hold the name. `program()` in `register.tsx` picks who answers the guards' own reads.
- A gate that cannot read its source refuses. When the hook throws, guarded calls are refused (the `.catch` on `tool.call`).

**Review credit** (`hooks/state/review.ts`, `guardsAfter`)
- A read counts only when its output holds git's own text: `host.show` for a file, the guard's own `git diff --no-ext-diff --no-textconv --text -M` for a diff (`showedFile`, `showedDiff`). Never credit from the command text alone: `exec >/dev/null`, a `git` shell function, an external diff or textconv, and `-diff` attributes all produce a command that looks right.
- Who reviews:
  - `pr-reviewer`;
  - `merge-session`;
  - the main loop once an `agile-11-merge-train` Skill call has *run* (set in `guardsAfter`);
  - an inline `merge-review-pr`, likewise only once its call ran.
- The build side never reviews: `agile-execution` agents, `build-session`, and the main loop after `agile-10-implement`.
- What credits reads waits for the call to run; what withholds credit applies at once.
- Each read in a `;` / `&&` chain counts on its own. None count:
  - after `||`;
  - after `&&` behind a command not known to succeed;
  - on a line with a heredoc, a `$'…'` quote, a `#` comment, a backgrounded command or a failed `cd`.
  - after a command that reshapes the shell (`set -e`, `exec`, `trap`, `alias`, `eval`, `source`, a function definition).
- When a parser differential is suspected, test it against real bash: stub `git(){ echo SHOWN:$2; }` and compare which shows ran with what `parseReads` credits.
- A `cd` or a sha variable is followed only when it surely ran.
- A path must be written from the repo root: `./` and `../` are refused. A quoted spec and `[ ]` in a path are read as git gets them.
- Coverage of a file at the head:

  | How | Rule |
  |---|---|
  | `full` | Read in full at the head |
  | `ranges` | Line ranges at the head that cover every line |
  | `carried` | Read at an ancestor, and the file is identical in both trees |
  | `delta` | A verified diff from a sha where the file counts, whatever the history between them. Diffs chain |

- GitHub's compare (the fallback when local git can't answer) answers nothing at 300 files or more.
- Chunks are sized by characters (25,000), not lines. A read that does not count gets a one-line note in that tool result (`context`), with the chunk plan.

**Fix rounds**
- A round starts with a push onto a reviewed head from which no round has started yet. Pushes onto unreviewed heads continue the round, so a fresh agent after a CI wait adds none.
- These are never a round:
  - a 3a update (merges and base commits only);
  - a push that restores this PR's own tree (its live head, a round's head, or a reviewed ancestor), sent in its own command;
  - a delete.
- Mutation checks stay local, never pushed (`agile-11-merge-train` Rules).

**Settings** (`hooks/state/config.ts`)
- One `userConfig` mode per gate: `enforce`, `warn` or `off`.
  - `guardPush` has no `off`.
  - `warn` means a toast and a Guards-tab entry; the model is not told.
  - `off` reads nothing.
- A repo's `CLAUDE.md` / `AGENTS.md` can only tighten a setting, and is read once at session start, because the loop can edit those files. `fixRounds` is floored before it is compared, and 0 from a repo is refused.

**Bypass** (`hooks/state/bypass.ts`)
- Only a person grants one: the pane button, or `/agile-board allow <id>` with origin `composer` or `bridge`. `/agile-board reset` is person-only too.
- Only the 3f gates, the fix cap and a ticket's cost cap can be bypassed. Push, grant and side-door changes go through config only.
- Refusals carry ids that are never reused, and the button and the command name that id, never a position in the list.
- A merge bypass covers one PR at one head, for 30 minutes, and never waives the pin: the merge must pin the allowed head. No head known means no offer.
- A fix bypass is one round, for 30 minutes.
- The ticket cap holds every build call to the tickets it names; the ticket its agent works counts beside them, so naming a decoy gets nothing; one opening a PR is held to the branch it opens (`--head`, `head=`, else the checked-out branch where it runs), and is refused when it can be tied to no ticket while any is over. Never let "names no ticket" mean "not held": that is how a model gets past it.
- A ticket-cap bypass covers calls naming that ticket, alone or with tickets under their cap, until it is done, parked or merged. There is no run-wide budget, so no ticketless bypass.
- `allowBypass: false` ignores stored bypasses.
- Every refusal that offers a bypass ends by telling the loop to report blocked and wait, never to hand the command to the person.

**Cost** (`hooks/state/cost.ts`)
- A ticket's cost is its subagents' request tokens times a price per model (any subagent, not only the loop's own, and the dearest tier when the model is unknown); the main session's requests are never a ticket's. Overhead is the ledger minus the tickets, so the run total always ties to the bill.
- `AGENT_MODEL` and `PRICES` are tables checked by a test against `*/agents/*.md` and `session-audit`'s `DEFAULT_PRICES`: change a model or a price in one place and the test names the other.
- A dispatch's description and prompt are model-written, so only a claim. What a subagent is shown to work (a state-changing call naming exactly one ticket: a Jira write, a push or checkout of a branch, a PR create/edit/merge) outranks it, and the first call that contradicts the claim moves all the agent has cost onto that ticket. Reads never move cost: a decoy mention would otherwise park an agent's cost on another ticket. Evidence from a shell line comes only from a command that itself starts with `git` or `gh` (`commandsOf` splits outside quotes and comments): a word in an `echo`, a string or a comment is no evidence. A Jira write on a decoy is still a real, visible side effect the model can fabricate; the Guards-tab warning is how that is seen, not a proof. Never infer a ticket from prose in a file or command output, only from the call's arguments.
- A subagent that names no ticket and shows none is counted as unattributed, never dropped: a cost nobody can see is worse than one that is visible and on no ticket. It moves onto a ticket the moment its work shows one.
- The cap reads the cost counted so far, which is updated per request: a build call can overshoot by the request in flight. That is the "acts on the next call" limit, not a gap to close.
- A cost outlives its ticket's place on the board: a new drain or a past sprint moves it to `carried`, and only a new run or a reset clears it.
- The median and cost per line count merged tickets only; the run total counts all.
- Lines come from `gh pr list` (`additions`, `deletions`), not the files call, so a PR merged before anyone read its files still has them.

**Docs**
- `docs/*.md` are user pages; exact rules and the command disclosure live in `docs/reference.md`.
- The pictures in `docs/img/` are drawn from the views: rerun `bun docs/img/generate.ts` after a view changes.

## Gotchas

**Code**
- **TDZ:** a module-level helper named like a local later in the same function throws `Cannot access … before initialization`. That happened with `live` versus `const live = await host.prView(…)`.
- **Memo keys:** `howRead` memoises per `Know` *and* per state object. `coverageOf` must build one state object for all files, or the memo is lost.
- **Store eviction:** `capShas` evicts by insertion order; re-insert a key you update.

**Engine test kit** (`claude plugin test`)
- `$.command.run` carries no `origin`, so a person-only command (`allow <id>`, `reset`) is refused in engine tests.
- Test a grant through the pane instead:
  1. `ui.mount` the Pane;
  2. `ui.press({ key: 'tab-guards' })`;
  3. `ui.find({ type: 'Button', text: /Allow once/ })` (the query field is `type`, not `tag`);
  4. press its `key`.

  A `Button` needs an explicit `key` prop to be pressable.
- The stub tool answers `ok`. A test whose read must count stubs `git -C /repo show …` with the same text (`stdout: 'ok\n'`).
- `tool.call` results may carry `context` (notes only the model reads); that is how read notes reach the reviewer.
- No local typecheck: `bunx tsc` finds no tsconfig. Point one at the `/plugin-types` declarations if you need it.

**Unit tests**
- `fakeHost.show` defaults to an empty file, which counts against any output. `diffText` defaults to `diffOf(changes)`. A test that reads a diff passes `diffOf([...])` as the output.
- A JS default parameter applies when `undefined` is passed: `read(host, cmd, undefined)` reads as the default reviewer. Call `guardsAfter` directly for the main loop.

**Docs and pictures**
- Browsers drop a `<text>` element's leading spaces even with `xml:space="preserve"`. The generator moves `x` instead.
- Some glyphs (`⏸`, `⏳`) are missing from common monospace fonts; the generator swaps them.
- Check a picture with headless Chrome:

  ```sh
  google-chrome --headless=new --screenshot=out.png file://…/x.svg
  ```

- Check Mermaid with `npx @mermaid-js/mermaid-cli` and `-p` set to a puppeteer config pointing at the system Chrome.

**Out of scope, on purpose**
- A merge commit that carries real changes passes as a 3a update (`rev-list --no-merges`), so it takes no fix round.
