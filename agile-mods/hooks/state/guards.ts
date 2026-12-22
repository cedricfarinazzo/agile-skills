// Pure checks behind the guard mods: each rule here is written as prose in a skill or agent file,
// and a hook refuses or annotates the call that breaks it.

import type { ciOf } from './board.ts'
import { sameSha } from './review.ts'

const str = (value: unknown) => (typeof value === 'string' ? value : '')
const short = (agentType: string) => agentType.split(':').at(-1) ?? agentType

const EDITING = new Set(['Write', 'Edit', 'NotebookEdit'])

// by tool name after the server prefix, so a server connected under another name is held the same
const POSTING_MCP = new Set([
  'add_issue_comment',
  'add_comment_to_pending_review',
  'add_reply_to_pull_request_comment',
  'pull_request_review_write',
  'update_pull_request',
  'merge_pull_request',
  'issue_write',
  'create_or_update_file',
  'push_files',
  'addCommentToJiraIssue',
  'addOrEditJiraIssueComment',
  'transitionJiraIssue',
  'editJiraIssue',
  'createJiraIssue',
  'createIssueLink',
  'createConfluencePage',
  'updateConfluencePage',
  'createConfluenceFooterComment',
  'createConfluenceInlineComment',
  // the current Atlassian server's names; its execute tools run any write by name
  'createConfluenceContent',
  'updateConfluenceContent',
  'addGraphContext',
  'executeWrite',
  'executeDestructive',
])

/** Whether a call links two Jira issues, by its own tool or through the Atlassian server's generic ones. */
const linksIssues = (tool: string, args: Record<string, unknown>) =>
  ['createIssueLink', 'addGraphContext'].includes(mcpName(tool)) || (/^execute(Write|Destructive)$/.test(mcpName(tool)) && /IssueLink$/.test(str(args.name)))

const mcpName = (tool: string) => tool.match(/^mcp__.+?__(.+)$/)?.[1] ?? ''

const unquoted = (command: string) => command.replace(/'[^']*'/g, "''").replace(/"(?:[^"\\]|\\.)*"/g, '""')

/**
 * A line split as the shell splits it: segments at `;` `|` `&` `(` `)`, a lone `{` or `}`, backticks and
 * newlines, words at blanks, with quotes and backslashes resolved (`"git"`, `gi''t`, `g\\it` and
 * `$'git'` are all `git`; a quoted commit message stays one word).
 */
export function shellWords(command: string): string[][] {
  const segments: string[][] = []
  let words: string[] = []
  let word = ''
  let open = false
  const endWord = () => {
    // a lone { or } is a brace group's edge, not a word; {owner} inside a word stays
    if (open && (word === '{' || word === '}')) {
      if (words.length) segments.push(words)
      words = []
    } else if (open) words.push(word)
    word = ''
    open = false
  }
  const endSegment = () => {
    endWord()
    if (words.length) segments.push(words)
    words = []
  }
  for (let i = 0; i < command.length; i++) {
    const c = command[i]!
    if (c === '\\') {
      word += command[++i] ?? ''
      open = true
    } else if (c === "'" || (c === '$' && command[i + 1] === "'")) {
      if (c === '$') i++
      const end = command.indexOf("'", i + 1)
      word += command.slice(i + 1, end < 0 ? undefined : end)
      i = end < 0 ? command.length : end
      open = true
    } else if (c === '"') {
      let j = i + 1
      while (j < command.length && command[j] !== '"') {
        if (command[j] === '\\') j++
        word += command[j] ?? ''
        j++
      }
      i = j
      open = true
    } else if (/\s/.test(c) && c !== '\n') endWord()
    else if (/[;|&()`\n]/.test(c)) endSegment()
    else {
      word += c
      open = true
    }
  }
  endSegment()
  return segments
}

// programs that print or search and run nothing else: a git word in their arguments is text
const READ_ONLY = /^(grep|egrep|fgrep|rg|echo|printf|cat|head|tail|wc|ls)$/

/**
 * Whether the whole line is one command of a program that runs nothing else, with nothing the shell
 * expands or runs: then a git word in it is an argument (`grep -rn git src/`). Unsure is not exempt.
 */
function textOnly(command: string): boolean {
  const segments = shellWords(command)
  return segments.length === 1 && !/[$`\\]/.test(command) && safeSegment(segments[0]!, READ_ONLY)
}

// programs that run text as commands: a shell, an interpreter, eval, source, xargs
// commands a line may run beside a git word that names push and still be read: git and gh themselves, cd, and the print/search programs
const SAFE_PROGRAM = /^(\S*\/)?(git|gh|agile-forge|cd|grep|egrep|fgrep|rg|echo|printf|cat|head|tail|wc|ls)$/

/** The program a segment runs: its first word after env assignments. */
const programOf = (words: string[]) => words.find(w => !/^\w+=/.test(w)) ?? ''

/** A segment whose program is on the list, and is not rg running a preprocessor (`--pre`, `--pre=`, `--pre-glob`). */
function safeSegment(words: string[], list: RegExp): boolean {
  const program = programOf(words)
  return list.test(program) && !(/(^|\/)rg$/.test(program) && words.some(w => w.startsWith('--pre')))
}

// where git and gh take message text: a word here that names git push is a message, not a command
const MESSAGE_FLAG = /^(-m|--message|-b|--body|-t|--title|--notes|--subject)$/
const isMessage = (words: string[], k: number) =>
  /^(\S*\/)?(git|gh|agile-forge)$/.test(words[0] ?? '') && (MESSAGE_FLAG.test(words[k - 1] ?? '') || /^--(message|body|title|notes|subject)=/.test(words[k]!))

/** A heredoc's body is data for the command that reads it: left out of the words, kept for the text checks. */
export const withoutHeredocs = (command: string) => command.replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\t*\2(?=\n|$)/g, '')

/**
 * The git subcommands a line could run: after every `git` word, wherever it stands (behind a wrapper,
 * a keyword, in a brace group), options skipped (`-C` and `-c` take a value), the next word. `?`
 * marks one that is unknown, read as the worst case: a computed subcommand (`git $(...)`), an
 * expansion on a line that pushes (`$G push`), or a line that hands text to a shell, an interpreter,
 * eval, source or xargs while naming git push. The text of `$(...)` and backticks is read as a line
 * of its own.
 */
export function gitCommandsOf(command: string, depth = 0): string[] {
  if (textOnly(command)) return []
  const found: string[] = []
  const segments = shellWords(withoutHeredocs(command))
  for (const words of segments) {
    words.forEach((w, i) => {
      if (!/(^|\/)git$/.test(w)) return
      let j = i + 1
      while (j < words.length && words[j]!.startsWith('-')) j += /^-[Cc]$/.test(words[j]!) ? 2 : 1
      const sub = words[j]
      if (sub !== undefined) found.push(/^[A-Za-z][\w.-]*$/.test(sub) ? sub : '?')
    })
  }
  if (depth < 3) for (const m of withoutHeredocs(command).matchAll(/\$\(([^()]*)\)|`([^`]*)`/g)) found.push(...gitCommandsOf(m[1] ?? m[2]!, depth + 1))
  return found
}

/**
 * A push the words cannot show, read as the worst case: a command reached through an expansion on a
 * line with a push word (`$G push`); a quoted word naming git push anywhere but in a git or gh
 * message (`awk 'BEGIN{system("git push")}'`, `ssh host 'git push'`); or git and push named on a
 * line that runs any program but git, gh, cd and the print/search ones. An allowlist, not a list of
 * runners: a program not on it is assumed able to run text.
 */
export function hiddenPush(command: string): boolean {
  if (textOnly(command)) return false
  const body = dataHeredocsOut(command)
  // gh runs no git: its arguments (`--event push`, a --body) are data
  const segments = shellWords(withoutHeredocs(body)).filter(words => !/(^|\/)(gh|agile-forge)$/.test(programOf(words)))
  // per segment: a computed command beside a push word, with no git push the words show in that segment
  if (segments.some(words => words.some(w => w.includes('$')) && words.includes('push') && !words.some((w, i) => /(^|\/)git$/.test(w) && pushAt(words, i) >= 0))) return true
  const names = (t: string) => /\bgit\b/.test(t) && /\bpush\b/.test(t)
  if (segments.some(words => words.some((w, k) => /\s/.test(w) && names(w) && !isMessage(words, k)))) return true
  // git and push named outside a message or gh's arguments (heredoc bodies a program reads included),
  // on a line that also runs anything but git, gh, cd or a print/search program
  // a git push the words show (behind a wrapper too) is read by gitCommandsOf: here only what another
  // program gets, and git close before push on one line, as a call to it is written (`["git", "push"]`)
  const others = segments.filter(words => !words.some((w, i) => /(^|\/)git$/.test(w) && pushAt(words, i) >= 0) && !/(^|\/)git$/.test(programOf(words)))
  // segments joined on one line: a pipe can hand one segment's words to the next (`echo push | xargs git`)
  const text = [others.map(words => words.join(' ')).join(' '), ...heredocBodies(body)].join('\n')
  return /\bgit\b[^\n]{0,40}?\bpush\b|\bpush\b[^\n]{0,40}?\bgit\b/.test(text.replace(/["'\\]/g, '')) && segments.some(words => !safeSegment(words, SAFE_PROGRAM))
}

// a heredoc read by one of these is data: written to a file, or a git or gh message
const DATA_READER = /^(\S*\/)?(cat|tee|git|gh|agile-forge)$/
const HEREDOC = /<<-?\s*(['"]?)(\w+)\1([^\n]*)\n([\s\S]*?)\n\t*\2(?=\n|$)/g
/** The program a heredoc feeds: the first word of its command, after env assignments and a `cd … &&`. */
function heredocReader(command: string, at: number): string {
  const line = command.slice(0, at).split(/\n|;|&&|\|\||\||\$\(/).at(-1) ?? ''
  return programOf(line.trim().split(/\s+/))
}
/** The line with every heredoc a data reader reads cut out, its delimiter line kept. */
const dataHeredocsOut = (command: string) =>
  command.replace(HEREDOC, (m, _q, _d, rest, _b, at) => (DATA_READER.test(heredocReader(command, at)) ? `<<''${rest}` : m))
/** The bodies of the heredocs left in a line. */
const heredocBodies = (command: string) => [...command.matchAll(HEREDOC)].map(m => m[4]!)

export const pushesIn = (command: string) => gitCommandsOf(command).some(c => c === 'push' || c === '?') || hiddenPush(command)

/** A gh command a line runs: its words after `gh`, without the repo and host options, which are noted. */
type GhCommand = { words: string[]; repo: boolean }

/** The text of each `$(…)`, parentheses balanced, and of each backtick pair: what the shell runs inside a line. */
function substitutionsOf(command: string): string[] {
  const out = [...command.matchAll(/(?<!\\)`([^`]*)`/g)].map(m => m[1]!)
  for (const m of command.matchAll(/(?<!\\)\$\(/g)) {
    const from = m.index! + 2
    let depth = 1
    let i = from
    for (; i < command.length && depth; i++) depth += command[i] === '(' ? 1 : command[i] === ')' ? -1 : 0
    out.push(command.slice(from, depth ? undefined : i - 1))
  }
  return out
}

/** Whether a git or gh segment takes word k as text: a message (`-am` too), or what git log searches for. */
const isText = (words: string[], k: number) =>
  /^(\S*\/)?(git|gh|agile-forge)$/.test(programOf(words)) &&
  (MESSAGE_FLAG.test(words[k - 1] ?? '') || /^(--grep|-S|-G)$/.test(words[k - 1] ?? '') ||
    // bundled (`-am`) only where git takes a message
    (/^-[a-z]*m$/.test(words[k - 1] ?? '') && words.some(w => /^(commit|tag|notes|merge|stash)$/.test(w))) || /^(--(message|body|title|notes|subject|grep)=|-[SG])/.test(words[k]!))

/**
 * Where gh stands in a segment: the word itself, or one the shell computes, options between or not
 * (`$X -R o/r pr merge`). -1 when the
 * segment starts at `pr` or `issue`, its program computed before a split (`$(…) pr merge`); -2 when nowhere.
 */
function ghAt(words: string[]): number {
  const g = words.findIndex(w => /(^|\/)(gh|agile-forge)$/.test(w))
  if (g >= 0) return g
  const sub = words.findIndex((w, i) => /^(pr|issue)$/.test(w) && GH_VERB.test(words[i + 1] ?? ''))
  const computed = words.findIndex(w => w.includes('$'))
  return sub === 0 ? -1 : sub > 0 && computed >= 0 && computed < sub ? computed : -2
}
const GH_VERB = /^(comment|review|merge|edit|close|ready|create)$/

/**
 * Every gh command a line could run, read from the words as the shell resolves them: behind a wrapper,
 * inside `$(…)`, in text or a heredoc another program gets (`bash -c "gh …"`). A message git or gh
 * takes, and what a print or search program is given, are data.
 */
function ghCommandsOf(command: string, depth = 0): GhCommand[] {
  if (textOnly(command)) return []
  const found: GhCommand[] = []
  const body = dataHeredocsOut(command)
  for (const words of shellWords(withoutHeredocs(body))) {
    const reads = safeSegment(words, READ_ONLY)
    const g = ghAt(words)
    if (g >= -1 && !reads) {
      const rest: string[] = []
      let repo = false
      for (let i = g + 1; i < words.length; i++) {
        const w = words[i]!
        if (/^(-R|--repo|--hostname)$/.test(w)) i++
        else if (!/^(-R\S|--(repo|hostname)=)/.test(w)) {
          rest.push(w)
          continue
        }
        repo = true
      }
      // behind a computed program, what stands before `pr` is its own wrapper or options
      const from = /(^|\/)(gh|agile-forge)$/.test(words[g] ?? '') ? 0 : Math.max(0, rest.findIndex(w => /^(pr|issue)$/.test(w)))
      found.push({ words: rest.slice(from), repo })
    }
    if (depth < 4 && !reads) {
      // text a program could run, a git alias or pager (`-c alias.x='!gh …'`) included
      words.forEach((w, k) => {
        if (/\s/.test(w) && /(\b|^-[A-Za-z]+?)(gh|agile-forge)\b/.test(w) && !isText(words, k)) found.push(...ghCommandsOf(w.replace(/^[\w.-]+=/, '').replace(/^!/, '').replace(/^-[A-Za-z]+?(?=(gh|agile-forge)\b)/, ''), depth + 1))
      })
    }
  }
  if (depth < 4) {
    for (const text of substitutionsOf(withoutHeredocs(body))) found.push(...ghCommandsOf(text, depth + 1))
    for (const text of heredocBodies(body)) found.push(...ghCommandsOf(text, depth + 1))
  }
  return found
}

/**
 * Whether a line names a gh command the words do not show, read as the worst case like a hidden push:
 * gh, then or before it pr or issue and the verb, outside messages, on a line that runs any program but
 * git, gh, cd and the print/search ones (`echo pr merge 42 | xargs gh`).
 */
function hiddenGh(command: string, verb: RegExp): boolean {
  if (textOnly(command)) return false
  const body = dataHeredocsOut(command)
  const segments = shellWords(withoutHeredocs(body))
  if (segments.every(words => safeSegment(words, SAFE_PROGRAM))) return false
  // a line that also runs a shell can hand it a message back (`git log --format=%B | sh`): nothing is text there
  const runs = segments.some(s => RUNNER.test(programOf(s)))
  const words = [...segments.flatMap(s => s.filter((_, k) => runs || !isText(s, k))), ...heredocBodies(body)].join(' ').split(/[^\w-]+/)
  // the program may be computed (`echo pr merge 42 | xargs $G`)
  const gh = words.includes('gh') || words.includes('agile-forge') || segments.some(s => !safeSegment(s, SAFE_PROGRAM) && s.some(w => w.includes('$')))
  return gh && words.some((w, i) => /^(pr|issue)$/.test(w) && verb.test(words[i + 1] ?? ''))
}

// programs that run the text they are given
const RUNNER = /^(\S*\/)?((ba|z|da|k)?sh|xargs|parallel|eval|source|\.)$/

const GH_POSTS: Record<string, RegExp> = { pr: /^(comment|review|merge|edit|close|ready)$/, issue: /^(comment|edit|close|create)$/ }

/** Whether a line runs only print and search programs and git commands that are not a push: a push named in what they search is text (`git show … | grep "git push"`). */
const onlyReads = (command: string) =>
  shellWords(withoutHeredocs(command)).every(words => safeSegment(words, READ_ONLY) || /(^|\/)git$/.test(programOf(words))) &&
  !gitCommandsOf(command).some(c => c === 'push' || c === '?')

/** Whether a line posts to GitHub or pushes: a posting gh command, a `gh api` write in any spelling, or a push. */
const postsIn = (command: string) =>
  ghCommandsOf(command).some(({ words }) => GH_POSTS[words[0] ?? '']?.test(words[1] ?? '')) ||
  hiddenGh(command, GH_VERB) ||
  // a graphql query is sent with fields too: it posts when it holds a mutation, or cannot be read
  ghApiCalls(command).some(c => (c.endpoint === 'graphql' ? /\bmutation\b/.test(graphqlSource(command) ?? 'mutation') : c.writes)) ||
  (!onlyReads(command) && pushesIn(command))

/**
 * The tool grants CLAUDE.md withholds on purpose, enforced for the agent whose loop makes the call.
 *
 * @param agentType the calling loop's agent type from `$.agent.list()` (`agile-execution:review-lens`)
 * @returns the refusal, or undefined when the call is allowed
 */
export function grantDenial(agentType: string, tool: string, args: Record<string, unknown>): string | undefined {
  const agent = short(agentType)
  if (agent === 'jira-postmortem' && linksIssues(tool, args)) {
    return 'jira-postmortem may not create issue links: agile-11-merge-train links colliding tickets itself.'
  }
  if (agent !== 'review-lens' && agent !== 'pr-reviewer') return undefined
  if (EDITING.has(tool)) return `${agent} reviews and never edits files: report the finding instead.`
  if (POSTING_MCP.has(mcpName(tool)) || (tool === 'Bash' && postsIn(str(args.command)))) {
    const owner = agent === 'review-lens' ? 'self-reviewer publishes the verdict' : 'the jira-postmortem step posts to Jira'
    return `${agent} never posts to the PR, Jira or Confluence (${owner}): return it in the receipt.`
  }
  if (agent === 'review-lens' && tool === 'Skill' && /implement-review$/.test(str(args.skill))) {
    return 'review-lens reads the implement-review SKILL.md as a file: invoking the skill runs its Step 3 and posts a duplicate verdict.'
  }
  return undefined
}

/** The PR a merge call targets, and the head it pins when the call pins one. */
export function mergeTargetOf(tool: string, args: Record<string, unknown>): { pr: number; head?: string } | undefined {
  if (mcpName(tool) === 'merge_pull_request' && typeof args.pullNumber === 'number') {
    return { pr: args.pullNumber, head: str(args.expectedHeadSha) || undefined }
  }
  const merge = tool === 'Bash' ? mergesIn(str(args.command)).find(m => m.pr !== undefined) : undefined
  return merge ? { pr: merge.pr!, head: merge.head } : undefined
}

const MERGE_VALUED = /^(-t|--subject|-b|--body|-F|--body-file|-A|--author-email|--match-head-commit)$/

/** Every `gh pr merge` of a line: its PR when a plain number names it, the head it pins, and whether it names a repo. */
function mergesIn(command: string): { pr?: number; head?: string; repo: boolean }[] {
  const merges = ghCommandsOf(command).filter(({ words }) => words[0] === 'pr' && words.includes('merge')).map(({ words, repo }) => {
    let named: string | undefined
    let head: string | undefined
    for (let i = words.indexOf('merge') + 1; i < words.length; i++) {
      const w = words[i]!
      if (MERGE_VALUED.test(w)) {
        i++
        if (w === '--match-head-commit') head = words[i]
      } else if (w.startsWith('--match-head-commit=')) head = w.slice('--match-head-commit='.length)
      else if (!w.startsWith('-')) named ??= w
    }
    return { ...(named && /^\d+$/.test(named) && { pr: Number(named) }), head: head && /^[0-9a-f]{7,40}$/.test(head) ? head : undefined, repo }
  })
  // one merge read twice (its words, and the $(…) around it) is one merge
  return merges.filter((m, i) => merges.findIndex(x => JSON.stringify(x) === JSON.stringify(m)) === i)
}

/**
 * Why the 3f gates cannot read a line's merge: it names no PR number (gh would merge the branch's own
 * PR, or one named by URL or branch), names another repo, or merges more than one PR. Such a merge would
 * otherwise go through with nothing checked.
 */
export function mergeFormProblem(command: string): string | undefined {
  const merges = mergesIn(command)
  if (!merges.length && !hiddenGh(command, /^merge$/)) return undefined
  if ((merges.length === 1 && merges[0]!.pr !== undefined && !merges[0]!.repo)) return undefined
  return 'the 3f gates read one merge per command, by PR number in this repo: gh pr merge <n> --squash --match-head-commit <reviewed sha>, with no URL, branch, variable or --repo.'
}

/** What the merge guard read itself, at the moment of the merge call. */
export type MergeFacts = {
  /** `gh pr view`: the live head and state; undefined when gh failed. */
  live?: { headRefOid: string; state: string }
  /** Every workflow run on the head (`gh run list --commit`); undefined when gh failed or the gate is off. */
  ci?: ReturnType<typeof ciOf>
  /** PR files no reviewer read in their landing form; undefined when the files could not be listed or the gate is off. */
  unread?: string[]
  /** For an unread file too large for one read, the chunk plan the refusal prints. */
  plans?: string[]
  /** Why reads by the caller did not count, as the guard recorded them. */
  skipped?: string[]
  /** Who asked: a session agent cannot dispatch pr-reviewer, so it is told to read again itself. */
  inline?: boolean
}

export type MergeGate = 'mergePin' | 'mergeCi' | 'mergeReview'
/** Which gates a merge checks: the off ones are skipped. */
export type MergeChecks = Record<MergeGate, boolean>
export const ALL_CHECKS: MergeChecks = { mergePin: true, mergeCi: true, mergeReview: true }

/**
 * The 3f gates on a train merge, checked against GitHub rather than the loop's account of it: the
 * head is pinned and is the live head, every workflow run on it finished green, and every file of
 * the PR was read by a reviewer at a sha where it has its landing content (in full, or by a diff
 * since a full read). A gate that cannot read its source fails: it fails closed. Each problem names
 * its gate, so a gate set to warn or off is told apart.
 */
export function mergeProblems(pr: number, pin: string | undefined, facts: MergeFacts, checks: MergeChecks = ALL_CHECKS): { gate: MergeGate; text: string }[] {
  const out: { gate: MergeGate; text: string }[] = []
  if (checks.mergePin && !pin) out.push({ gate: 'mergePin', text: `pin the reviewed head: gh pr merge ${pr} --squash --match-head-commit <reviewed sha> (or expectedHeadSha), so GitHub refuses a head that moved after the review.` })
  const { live, ci, unread } = facts
  if (!live) {
    const gate = (['mergePin', 'mergeCi', 'mergeReview'] as MergeGate[]).find(g => checks[g])
    if (gate) out.push({ gate, text: `PR #${pr}: the merge guard could not read the PR (gh pr view ${pr} failed), so it refuses rather than merge unchecked. Check gh auth and retry.` })
    return out
  }
  if (live.state !== 'OPEN') return []
  const sha = live.headRefOid
  if (checks.mergePin && pin && !sameSha(sha, pin)) {
    out.push({ gate: 'mergePin', text: `PR #${pr}: the pinned head ${pin.slice(0, 12)} is not the PR head ${sha.slice(0, 12)}. Review the delta (git diff ${pin.slice(0, 12)}..${sha.slice(0, 12)}), re-enter 3e on the new head, and pin it.` })
  }
  if (checks.mergeCi) {
    if (!ci) out.push({ gate: 'mergeCi', text: `PR #${pr}: the merge guard could not read CI on ${sha.slice(0, 12)} (gh run list --commit failed), so it refuses. Retry once gh answers.` })
    else if (ci.state === 'none') out.push({ gate: 'mergeCi', text: `PR #${pr}: no CI run on ${sha.slice(0, 12)}. Wait for the run on this head (3e) before merging.` })
    else if (ci.state === 'pending') out.push({ gate: 'mergeCi', text: `PR #${pr}: CI on ${sha.slice(0, 12)} has not finished (${ci.detail}). Wait for it (3e), then merge.` })
    else if (ci.state === 'red') out.push({ gate: 'mergeCi', text: `PR #${pr}: CI on ${sha.slice(0, 12)} is red (${ci.detail}). Fix it (3c), re-enter 3e, then merge.` })
  }
  if (checks.mergeReview) {
    if (!unread) out.push({ gate: 'mergeReview', text: `PR #${pr}: the merge guard could not list the PR's files (gh api pulls/${pr}/files failed), so it cannot check the review covered them. Retry once gh answers.` })
    else if (unread.length) {
      const shown = unread.slice(0, 5).join(', ') + (unread.length > 5 ? ` and ${unread.length - 5} more` : '')
      const plans = facts.plans?.length ? ` Too large for one read: ${facts.plans.join('; ')}.` : ''
      const skipped = facts.skipped?.length ? ` Reads that did not count: ${facts.skipped.slice(0, 3).join('; ')}.` : ''
      const next = facts.inline ? 'read what is missing yourself (3b), then merge' : 're-dispatch pr-reviewer on what is missing'
      out.push({ gate: 'mergeReview', text: `PR #${pr}: no review read ${unread.length} file(s) as they land at ${sha.slice(0, 12)}: ${shown}. A review reads each file in full with its own command, git show <sha>:<path> (a file over 25,000 characters in consecutive sed -n A,Bp chunks), or, after a fix, the diff from the reviewed sha: git diff <reviewed sha>..<head> (merge-review-pr step 4).${plans}${skipped} Then ${next}.` })
    }
  }
  return out
}

/** The first problem of a merge, or undefined: every gate enforced. */
export const mergeDenial = (pr: number, pin: string | undefined, facts: MergeFacts) => mergeProblems(pr, pin, facts)[0]?.text

const BASE = /^(main|master)$/

/**
 * A push that the autonomous loop must never make: onto the base branch, or a force push
 * without a lease.
 *
 * @param branch the branch checked out where the push runs, for a push that names no refspec
 * @param base the repo's configured `base-branch`, protected beside main and master
 */
export function pushDenial(command: string, branch: string | undefined, base?: string): string | undefined {
  const isBase = (b: string) => BASE.test(b) || b === base
  // read twice, from the raw text split at its separators and from the words as the shell resolves them
  // (quotes, escapes, newlines), so neither a quoted `"main"` nor an escaped `m\ain` slips past
  const raw = command.split(/&&|\|\||;|\||\n/).filter(pushesIn).map(p => p.trim().split(/\s+/).map(w => w.replace(/^["']|["']$/g, '')))
  const resolved = shellWords(withoutHeredocs(command)).filter(words => words.some((w, i) => /(^|\/)git$/.test(w) && pushAt(words, i) >= 0))
  for (const all of [...raw, ...resolved]) {
    const at = all.indexOf('push')
    if (at < 0) continue
    const words = all.slice(at + 1)
    const flags = words.filter(w => w.startsWith('-'))
    const lease = flags.some(f => /^--force-with-lease/.test(f))
    if (flags.some(f => f === '--force' || f === '--mirror' || /^-[a-zA-Z]*f/.test(f)) || (!lease && words.some(w => w.startsWith('+')))) {
      return 'the loop never force-pushes without a lease: use --force-with-lease, and say so in the receipt.'
    }
    const refs = words.filter(w => !w.startsWith('-') && !/^\d*[<>&]/.test(w)).slice(1)
    if (refs.some(r => /[$`]/.test(r))) return 'the loop names the branch it pushes: a computed push target ($VAR, $(...)) cannot be checked against main.'
    const targets = refs.map(r => r.replace(/^\+/, '').split(':').at(-1)!.replace(/^refs\/heads\//, '')).map(r => (r === 'HEAD' ? branch ?? r : r))
    const target = targets.find(isBase) ?? (!refs.length && branch && isBase(branch) ? branch : undefined)
    if (target) return `the loop never pushes to ${target}: work lands through a PR and gh pr merge.`
  }
  return undefined
}

/** Fix rounds per PR after a review, by default (`fixRounds` option): this many, then 3d. */
export const FIX_ROUNDS = 3

/** A 3c dispatch: `fix-until-satisfied` by agent, or `merge-fix-until-satisfied` inline. */
export const isFixDispatch = (tool: string, args: Record<string, unknown>) =>
  (tool === 'Agent' && /(^|:)fix-until-satisfied$/.test(str(args.subagent_type))) || (tool === 'Skill' && /(^|:)merge-fix-until-satisfied$/.test(str(args.skill)))

/** The fix rounds a PR had: the reviewed head each round pushed onto, and rounds a person allowed past the cap. */
export type Rounds = { heads: string[]; extra?: number }

/**
 * The fix-round cap on a push that starts a new round (a push onto a reviewed head no round started
 * from): refused once the PR had `cap` rounds, plus any a person allowed.
 */
export function fixDenial(pr: number, rounds: Rounds | undefined, cap = FIX_ROUNDS): string | undefined {
  if (!cap || !rounds || rounds.heads.length < cap + (rounds.extra ?? 0)) return undefined
  return `PR #${pr}: ${rounds.heads.length} fix rounds already pushed after a review (onto ${rounds.heads.map(h => h.slice(0, 7)).join(', ')}). The fixes are not converging: take 3d (blocked postmortem, PR left open) and let a human decide.`
}

/** What a push sends where, read from the command: the directory it runs in, each `src:dst`, and whether it deletes. */
export type PushPlan = { dir?: string; refs: { src: string; dst: string }[]; delete?: boolean; commits?: boolean }
/** A step that may come before a push: staging, committing, and git commands that only read. */
const BEFORE_PUSH = /^git(?:\s+-C\s+\S+)?\s+(add|commit|fetch|status|log|diff|show|rev-parse|branch\s+--show-current)\b/

const PUSH_FLAGS = /^(-u|--set-upstream|--force-with-lease(=\S+)?|--no-verify|-q|--quiet|-v|--verbose|--porcelain|-f|--force|-d|--delete)$/
// tail, not head: head exits early and its closed pipe can kill the push mid-way
const OUTPUT_TAIL = /(?:\s+2>&1)?(?:\s*\|\s*tail(?:\s+-n)?(?:\s+-?\d+)?)?$/
const unquote = (w: string) => w.replace(/^"([^"]*)"$|^'([^']*)'$/, '$1$2')

/**
 * Reads a command that pushes, or says why it cannot be read with certainty. Only `&&` chains, a
 * `cd <dir>` or `git -C <dir>`, one `git push`, flags from a known list, and named refs are modelled:
 * anything else the shell could run differently (`;`, a pipe, `$`, a subshell, `--all`, `-o <x>`) is
 * refused, since the cap could not tell which branch it sends. No refs: the branch's own push target.
 */
export function pushPlanOf(command: string): PushPlan | { error: string } {
  // what the push prints, merged and trimmed, changes nothing it sends
  command = command.trim().replace(OUTPUT_TAIL, '')
  // a commit message in a quoted heredoc is text the shell never expands: it reads as an empty message
  command = command.replace(/"\$\(cat\s+<<-?\s*'(\w+)'\n(?:(?!\n\t*\1\n)[\s\S])*?\n\t*\1\n\)"/g, '""').replace(/<<-?\s*'(\w+)'([^\n]*)\n(?:(?!\n\t*\1(?:\n|$))[\s\S])*?\n\t*\1(?=\n|$)/g, '$2')
  // quoted text set aside as tokens, so a quoted && or ; is not read as shell syntax
  const quoted: string[] = []
  const flat = command.replace(/'[^']*'|"[^"$`\\]*"/g, q => `\u0000${quoted.push(q) - 1}\u0000`)
  if (/[;|`$<>()\n\\]|(?<!&)&(?!&)/.test(flat.replace(/&&/g, ''))) return namedPushes(command) ?? { error: 'a push in the loop is one plain command' }
  const restore = (t: string) => t.replace(/\u0000(\d+)\u0000/g, (_, n) => quoted[Number(n)]!)
  const segments = flat.split('&&').map(c => restore(c.trim()))
  const pushes = segments.filter(pushesIn)
  if (pushes.length !== 1) return { error: 'a command pushes once' }
  // before the push: cd, staging and committing, and git reads. A commit there makes new work the cap
  // cannot see before the call, so such a push always takes a round
  let dir: string | undefined
  let commits = false
  for (const seg of segments.slice(0, segments.indexOf(pushes[0]!))) {
    const cd = seg.match(/^cd\s+(\S+)$/)
    if (cd) {
      dir = unquote(cd[1]!)
      continue
    }
    const git = seg.match(BEFORE_PUSH)
    if (!git) return namedPushes(command) ?? { error: 'only a cd, git add, git commit or a git read may run before a push in the same command' }
    if (/^(add|commit|fetch)$/.test(git[1]!)) commits = true
  }
  const words = pushes[0]!.split(/\s+/).map(unquote)
  if (!/(^|\/)git$/.test(words[0]!)) return { error: 'a push in the loop runs git directly, with no prefix' }
  let i = 1
  if (words[i] === '-C') {
    dir = words[i + 1]
    i += 2
  }
  if (words[i] !== 'push') return { error: 'git options before push are not read' }
  const args = words.slice(i + 1)
  const bad = args.find(a => a.startsWith('-') && !PUSH_FLAGS.test(a))
  if (bad) return { error: `the push option ${bad} is not read` }
  const [, ...specs] = args.filter(a => !a.startsWith('-'))
  const refs = specs.map(spec => {
    const [src, dst] = spec.replace(/^\+/, '').split(':')
    const clean = (r: string) => r.replace(/^refs\/heads\//, '')
    return { src: clean(src!), dst: clean(dst ?? src!) }
  })
  // a delete (`--delete`, or `:<branch>` for every ref) sends no commit
  const deletes = args.some(a => a === '-d' || a === '--delete') || (refs.length > 0 && refs.every(r => r.src === ''))
  return { ...(dir && { dir }), refs, ...(deletes && { delete: true }), ...(commits && { commits: true }) }
}

/**
 * A line the plan cannot read as a whole (a script with `;`, newlines, pipes or `$`), read push by
 * push: each `git push` the words show must name its remote and every branch it sends, plainly, and
 * nothing may hide another push. Each counts as a round, since the line may commit around it.
 */
function namedPushes(command: string): PushPlan | undefined {
  if (hiddenPush(command) || gitCommandsOf(command).includes('?')) return undefined
  // head exits early and its closed pipe can kill the push mid-way
  if (/\bpush\b[^\n;&|]*(&>?\d?\s*)?\|\s*head\b/.test(command)) return undefined
  const segments = shellWords(withoutHeredocs(command))
  const refs: { src: string; dst: string }[] = []
  let bare = 0
  for (const words of segments) {
    const at = words.findIndex((w, i) => /(^|\/)git$/.test(w) && pushAt(words, i) >= 0)
    if (at < 0) continue
    // redirections are not arguments: each is dropped wherever it stands, with its target when that is a
    // word of its own (`2>&1` splits as `2>`, its `&1` ending the segment); every other word is read
    const tail = words.slice(pushAt(words, at) + 1)
    const args: string[] = []
    for (let i = 0; i < tail.length; i++) {
      const a = tail[i]!
      if (/^\d*(>>?|<|>&|<&|&>)/.test(a)) {
        if (/^\d*(>>?|<|>&|<&|&>)$/.test(a)) i++
        continue
      }
      args.push(a)
    }
    if (args.some(a => a.startsWith('-') && !PUSH_FLAGS.test(a)) || args.some(a => /[$`*?]/.test(a))) return undefined
    const [, ...specs] = args.filter(a => !a.startsWith('-'))
    const deletes = args.some(a => a === '-d' || a === '--delete')
    if (!specs.length) {
      bare++
      continue
    }
    for (const spec of specs) {
      // a ref is a plain name: anything else (`;` from find -exec, a glob) is not read
      if (!/^\+?[\w./-]*(:[\w./-]+)?$/.test(spec)) return undefined
      const [src, dst] = spec.replace(/^\+/, '').split(':')
      const clean = (r: string) => r.replace(/^refs\/heads\//, '')
      const to = clean(dst ?? src!)
      if (!to) return undefined
      if (to === 'HEAD') {
        bare++
        continue
      }
      refs.push({ src: deletes ? '' : clean(src!), dst: to })
    }
  }
  if (!bare) return refs.length ? { refs, commits: true } : undefined
  // a push that names no branch sends the checked-out one: read only when the line does not move it and
  // runs in one place, its leading cd (a `git -C`, or a cd later on, could put it elsewhere)
  if (bare > 1 || refs.length || !segments.every(staysPut)) return undefined
  // the directory: each cd before the push, followed in order (one inside a loop or a subshell is not seen
  // apart, so a line with control flow is not read)
  if (segments.some(w => w[0] === 'git' && w[1] === '-C') || /\b(for|while|until|if|case)\b[^\n]*\b(do|then|in)\b|\(/.test(withoutHeredocs(command).replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, '""'))) return undefined
  let dir: string | undefined
  for (const words of segments.slice(0, segments.findIndex(w => w.some((x, i) => /(^|\/)git$/.test(x) && pushAt(w, i) >= 0)))) {
    if (words[0] !== 'cd') continue
    const to = words[1]
    if (!to || /[$`~*?]/.test(to) || to === '-') return undefined
    dir = to.startsWith('/') || !dir ? to : `${dir}/${to}`
  }
  return { ...(dir && { dir }), refs: [], commits: true }
}

/** A segment that leaves the checked-out branch and its push target as they are: no git, or a git read. */
function staysPut(words: string[]): boolean {
  const g = words.findIndex(w => /(^|\/)git$/.test(w))
  // another program can move the branch too (`gh pr checkout`, a script running git switch): a word that
  // names a checkout, a switch or a worktree anywhere in the segment is read as one
  if (words.some(w => /^(checkout|switch|worktree|co)$/.test(w))) return false
  if (g < 0) return true
  let j = g + 1
  while (j < words.length && words[j]!.startsWith('-')) j += /^-[Cc]$/.test(words[j]!) ? 2 : 1
  const sub = words[j] ?? ''
  // git branch only to print it: -u, -m, -f and friends move what a bare push sends
  if (sub === 'branch') return words.slice(j + 1).every(w => /^(--show-current|--list|-a|-r|-v|-vv)$/.test(w))
  return STAYS.test(sub)
}

// git commands that leave the checked-out branch where it is
const STAYS = /^(add|commit|status|log|diff|show|rev-parse|fetch|push|ls-files|ls-remote|ls-tree|blame|grep|shortlog|describe|cat-file|rev-list|merge-base|merge-tree|for-each-ref|stash)$/

/** The index of `push` in a `git [-C <dir>] push …` that starts at word i, or -1. */
function pushAt(words: string[], i: number): number {
  let j = i + 1
  if (words[j] === '-C') j += 2
  return words[j] === 'push' ? j : -1
}

const GITHUB_BRANCH_WRITES = new Set(['push_files', 'create_or_update_file', 'delete_file', 'create_branch', 'update_pull_request_branch'])
/** Whether a `gh api` call writes: an explicit method other than GET, or fields with no method. */
function ghApiWrites(command: string): boolean {
  const call = command.match(/\b(?:gh|agile-forge)\s+api\b[^&;|]*/)?.[0]
  if (!call) return false
  const method = call.match(/(?:\s-X\s*|\s--method[=\s]+)([A-Za-z]+)/)?.[1]
  return method ? method.toUpperCase() !== 'GET' : /\s(-f|-F|--field|--raw-field|--input)[=\s]/.test(call)
}
// the API writes the loop makes: comments, replies, reviews and labels on issues and PRs (an allowlist: any other write is refused)
const GH_API_WRITE_OK = /^\/?repos\/(?!\.\.?\/)[^/\s#%?\\]+\/(?!\.\.?\/)[^/\s#%?\\]+\/(issues\/\d+\/(comments|labels)|issues\/comments\/\d+|pulls\/\d+\/(comments(\/\d+\/replies)?|reviews(\/\d+(\/events)?)?|requested_reviewers)|pulls\/comments\/\d+(\/replies)?)$/

// gh api options that take a value, so the endpoint is the first word that is neither an option nor a value
const GH_API_VALUED = /^(-X|--method|-f|-F|--field|--raw-field|-H|--header|--input|-q|--jq|-t|--template|--hostname|-p|--preview|--cache)$/

/**
 * Each `gh api` call in a line, read from its own words: its endpoint (the first argument that is
 * not an option or an option's value; '' when none) and whether it writes (a method other than GET,
 * or fields with no method). Inside $(...) and backticks too, since the words split there.
 */
function ghApiCalls(command: string): { endpoint: string; writes: boolean }[] {
  return shellWords(command).flatMap(words => {
    const calls: { endpoint: string; writes: boolean }[] = []
    words.forEach((w, g) => {
      if (!/(^|\/)(gh|agile-forge)$/.test(w)) return
      // gh's own options may come before the subcommand (`gh -R o/r api`, `gh --repo=o/r api`)
      let at = g + 1
      while (at < words.length && words[at]!.startsWith('-')) at += /^(-R|--repo|--hostname)$/.test(words[at]!) ? 2 : 1
      if (words[at] !== 'api') return
      at -= 1
      let endpoint = ''
      let method: string | undefined
      let fields = false
      for (let i = at + 2; i < words.length; i++) {
        const x = words[i]!
        const eq = x.match(/^(--method|-X)=?(.*)$/)
        if (eq) method = eq[2] || words[++i]
        else if (/^(-f|-F|--field|--raw-field|--input)(=.*)?$/.test(x)) {
          fields = true
          if (!x.includes('=')) i++
        } else if (/^(-f|-F)\S/.test(x)) fields = true
        else if (GH_API_VALUED.test(x)) i++
        else if (!x.startsWith('-') && !endpoint) endpoint = x
      }
      calls.push({ endpoint, writes: method ? method.toUpperCase() !== 'GET' : fields })
    })
    return calls
  })
}
/**
 * The query text of every `gh api graphql` call in a line, when each is a literal `-f query=…` (or
 * `-F`, `--raw-field`, `--field`) that the line spells out in single quotes; undefined when any is not.
 */
function graphqlQueries(command: string): string | undefined {
  const texts: string[] = []
  for (const words of shellWords(command)) {
    const g = words.findIndex((w, i) => /(^|\/)(gh|agile-forge)$/.test(w) && words.slice(i + 1).includes('api') && words.slice(i + 1).includes('graphql'))
    if (g < 0) continue
    const rest = words.slice(g + 1)
    if (rest.some(w => w === '--input' || /^--input=/.test(w))) return undefined
    const fields = rest.flatMap((w, i) => (/^(-f|-F|--field|--raw-field)$/.test(w) ? [rest[i + 1] ?? ''] : /^(--field|--raw-field)=/.test(w) ? [w.replace(/^[^=]+=/, '')] : /^-[fF]\S/.test(w) ? [w.slice(2)] : []))
    const query = fields.filter(f => f.startsWith('query='))
    if (query.length !== 1 || /^query=@/.test(query[0]!)) return undefined
    // the raw line must hold the query in single quotes, so the shell expanded nothing in it
    const text = query[0]!.slice('query='.length)
    if (!command.includes(`query='${text}'`)) return undefined
    texts.push(text)
  }
  return texts.length ? texts.join('\n') : undefined
}
/** The graphql text of a line to judge: its literal queries, or the line itself when nothing in it is computed; undefined when a query cannot be read. */
const graphqlSource = (command: string): string | undefined =>
  graphqlQueries(command) ?? (/\$|@|--input/.test(command.replace(/\$\w+\s*:/g, '')) ? undefined : command)
const GRAPHQL_WRITE_OK = /^(addPullRequestReviewThreadReply|addPullRequestReviewComment|addPullRequestReview|submitPullRequestReview|addComment|updateIssueComment|resolveReviewThread|unresolveReviewThread|addLabelsToLabelable|removeLabelsFromLabelable)$/

// the GitHub MCP writes the loop may make: comments, reviews, PR edits; merge and create are gated by 3f and the ticket cap
const GITHUB_MCP_WRITE_OK = new Set(['add_issue_comment', 'add_comment_to_pending_review', 'add_reply_to_pull_request_comment', 'pull_request_review_write',
  'update_pull_request', 'create_pull_request', 'merge_pull_request', 'issue_write', 'sub_issue_write', 'update_issue_comment', 'request_copilot_review'])
const isReadTool = (name: string) => /^(get|list|search)_|_read$/.test(name)
// a server named for GitHub: default-deny, only its read tools and the listed writes pass
const isGithubServer = (tool: string) => /^mcp__[^_]*github[^_]*__/i.test(tool) || /^mcp__.+_github__/i.test(tool)
// on any other server, a snake_case tool that writes (GitHub-style tools under another name; Atlassian's are camelCase)
const isSnakeWrite = (name: string) => /^(create|update|delete|push|merge|fork|add|remove|rename|transfer|archive|set|assign|run|rerun|dispatch|cancel|trigger|enable|disable)_|_write$/.test(name)

// git's own commands: inside the loop, any other word after git is an alias, which could hide a push
const GIT_COMMANDS = new Set(('add am annotate apply archive bisect blame branch bundle cat-file check-attr check-ignore check-ref-format ' +
  'checkout cherry cherry-pick clean clone column commit commit-graph commit-tree config count-objects credential describe diff diff-files ' +
  'diff-index diff-tree difftool fetch for-each-ref format-patch fsck gc grep hash-object help init interpret-trailers lfs log ls-files ' +
  'ls-remote ls-tree maintenance merge merge-base merge-file merge-tree mergetool mktree mv name-rev notes pack-refs prune pull push ' +
  'range-diff read-tree rebase reflog remote repack replace rerere reset restore rev-list rev-parse revert rm shortlog show show-branch ' +
  'show-ref sparse-checkout stash status submodule switch symbolic-ref tag update-index update-ref var verify-commit verify-tag version ' +
  'whatchanged worktree write-tree').split(' '))

// gh's own commands: inside the loop, any other word after gh is an alias or an extension
const GH_COMMANDS = new Set(('agent-task alias api attestation auth browse cache co codespace completion config copilot extension gist gpg-key ' +
  'issue label org pr preview project release repo ruleset run search secret ssh-key status variable workflow help version').split(' '))

// a Forgejo server's other doors: its API called by hand, or another client. What only reads is listed; the rest is refused
const FORGE_CLIENT = /^(\S*\/)?(fj|tea|berg)$/
const FORGE_GROUP = /^(prs?|pulls?|issues?|repos?|actions|releases?|branch(es)?|tags?|labels?|api|comments?|org|wiki|webhooks?)$/
const FORGE_READ = /^(view|search|status|list|ls|tasks)$/
const FORGE_WRITE = /^(merge|create|edit|close|reopen|approve|reject|review|comment|delete|rm|update|dispatch|checkout|add|set)$/
// programs and shell words that may stand on such a line beside git, gh, cd and the print/search ones: none runs text it is given
const BESIDE = /^(jq|sort|uniq|cut|tr|sleep|true|false|test|\[|\[\[|for|done|fi|break|)$/
const LEADS = /^(do|then|else|if|while|until|!)$/

/** Whether a curl call is a plain read: only the options listed, and addresses the line shows. */
function curlReads(args: string[]): boolean {
  for (let i = 0; i < args.length; i++) {
    const w = args[i]!
    if (/^\d?>>?$/.test(w)) i++
    else if (/^\d?>/.test(w) || /^-[sSfLkgiIv]+$/.test(w) || /^--(silent|show-error|fail|location|head|include|compressed)$/.test(w)) continue
    else if (/^-[sSfLkgiIv]*[Howm]$/.test(w) || /^--(header|output|write-out|max-time|retry)$/.test(w)) {
      const value = args[++i] ?? ''
      // a header can carry another method
      if (/^-\w*H$|^--header$/.test(w) && (/method/i.test(value) || /^[$@]/.test(value))) return false
    } else if (w.startsWith('-') || !w.includes('/')) return false
  }
  return true
}

/** Whether another client's command only reads: its group and verb in plain sight, and no writing verb after them. */
function clientReads(words: string[]): boolean {
  let i = 1
  while (/^(-H|--host)$/.test(words[i] ?? '')) i += 2
  const rest = words.slice(i)
  if (/^(whoami|version|help|--help|--version)$/.test(rest[0] ?? '')) return rest.length === 1
  return FORGE_GROUP.test(rest[0] ?? '') && FORGE_READ.test(rest[1] ?? '') && !rest.slice(2).some(w => FORGE_WRITE.test(w) || w.includes('$'))
}

function forgeDoor(command: string, touched = false, depth = 0): string | undefined {
  if (textOnly(command)) return undefined
  const body = dataHeredocsOut(command)
  const segments = shellWords(withoutHeredocs(body))
  // a line that also runs a shell can hand it a message back: nothing is text there
  const runs = segments.some(s => RUNNER.test(programOf(s)))
  const words = segments.flatMap(s => s.filter((_, k) => runs || !isText(s, k)))
  const text = [...words, ...heredocBodies(runs ? command : body)].join(' ')
  const named = text.split(/[\s"'`;&|()=]+/)
  const api = /\/pulls\/[^\s/]+\/(merge|update)\b/.test(text) || (/\brepos\/[^\s/]+\/[^\s/]/.test(text) && (/:\/\/|\/api\/v1\b/.test(text) || named.some(w => /^(\S*\/)?(curl|wget|https?|xh)$/.test(w))))
  const client = named.some(w => FORGE_CLIENT.test(w)) && named.some(w => FORGE_GROUP.test(w))
  if (touched || api || client) {
    const refused = 'the loop writes to a Forgejo server with git push and agile-forge, where the guards read it. By hand it only reads: a plain curl GET, or a view or list of another client, piped to nothing but jq, sort or a print or search program.'
    // an address put together from a value that could hold options
    if (words.some(w => /^\w+=(-|.*\s-)/.test(w))) return refused
    for (const s of segments) {
      const from = s.findIndex(w => !LEADS.test(w) && !/^\w+=/.test(w))
      const own = from < 0 ? [] : s.slice(from)
      const program = own[0] ?? ''
      const ok = /^(\S*\/)?curl$/.test(program) ? curlReads(own.slice(1)) : FORGE_CLIENT.test(program) ? clientReads(own) : BESIDE.test(program) || safeSegment(own, SAFE_PROGRAM)
      if (!ok) return refused
    }
  }
  if (depth < 4) for (const inner of substitutionsOf(withoutHeredocs(body))) {
    const found = forgeDoor(inner, touched || api || client, depth + 1)
    if (found) return found
  }
  return undefined
}

/**
 * A write to GitHub the loop must make with git or gh pr, where the guards read it: a branch written
 * through the API or a GitHub MCP tool, a merge through the API, or a git alias or config override
 * that could hide a push.
 */
export function sideDoorDenial(tool: string, args: Record<string, unknown>): string | undefined {
  const name = mcpName(tool)
  if (GITHUB_BRANCH_WRITES.has(name) || (!isReadTool(name) && !GITHUB_MCP_WRITE_OK.has(name) && (isGithubServer(tool) || (/^mcp__/.test(tool) && isSnakeWrite(name))))) {
    return 'the loop writes to a branch with git push, where the guards read it, not through the GitHub API.'
  }
  const command = tool === 'Bash' ? str(args.command) : ''
  if (!command) return undefined
  if (ghApiCalls(command).some(c => c.writes && /\/pulls\/\d+\/merge$/.test(c.endpoint))) {
    return 'the loop merges with gh pr merge <n> --squash --match-head-commit <reviewed sha>, where the 3f gates read it, not through the API.'
  }
  const calls = ghApiCalls(command)
  // a call that writes: its own endpoint must be listed; a write the reader cannot place, or a gh api word the words do not show, is refused
  if (calls.some(c => c.writes && c.endpoint !== 'graphql' && !GH_API_WRITE_OK.test(c.endpoint)) || (!calls.length && ghApiWrites(command))) {
    return 'the loop writes to GitHub through the API only for comments, replies, reviews and labels; branches change with git push, where the guards read it.'
  }
  if (calls.some(c => c.endpoint === 'graphql')) {
    const graphql = 'the loop writes to GitHub through GraphQL only for comments, replies, reviews and labels, with the query written out; branches change with git push, where the guards read it.'
    // each graphql call's query, from its own words: a literal `query=` the line shows in full is judged by
    // itself; a query the line does not show (a variable, a file, stdin) cannot be read
    const source = graphqlSource(command)
    if (source === undefined) return graphql
    if (/\bmutation\b/.test(source)) {
      const fields = [...source.matchAll(/(?:\w+\s*:\s*)?(\w+)\s*\(\s*input\s*:/g)].map(m => m[1]!)
      if (!fields.length || fields.some(f => !GRAPHQL_WRITE_OK.test(f))) return graphql
    }
  }
  const door = forgeDoor(command)
  if (door) return door
  if (/\bGIT_CONFIG_(COUNT|KEY_|VALUE_|PARAMETERS|GLOBAL|SYSTEM)/.test(command)) return 'the loop does not override git config through the environment.'
  if (shellWords(command).some(w => /^(gh|agile-forge)$/.test(w[0]!) && w[1] === 'repo' && w[2] === 'sync')) return 'the loop writes to a branch with git push, where the guards read it, not through gh repo sync.'
  for (const words of shellWords(command)) {
    const at = words.findIndex(w => /(^|\/)(gh|agile-forge)$/.test(w))
    // gh's own options before the subcommand: -R/--repo and --hostname take a value
    let k = at + 1
    while (at >= 0 && k < words.length && words[k]!.startsWith('-')) k += /^(-R|--repo|--hostname)$/.test(words[k]!) ? 2 : 1
    const sub = at < 0 ? undefined : words[k]
    if (sub === undefined) continue
    if (sub === 'host' && /agile-forge$/.test(words[at]!)) continue // prints which server it is
    if (!GH_COMMANDS.has(sub)) return `the loop runs gh's own commands by name: "gh ${sub}" is not one (an alias or extension could hide a push).`
    if ((sub === 'alias' && words.includes('set')) || sub === 'extension') return 'the loop does not add gh aliases or run gh extensions: either could hide a push.'
  }
  const alias = gitCommandsOf(command).find(c => !GIT_COMMANDS.has(c))
  if (alias === '?') return 'the loop runs git\'s own commands by name: a computed git subcommand could hide a push.'
  if (alias) return `the loop runs git's own commands by name: "git ${alias}" is not one (an alias could hide a push).`
  return undefined
}

export const PUSH_FORM = 'run the push as [cd <dir> &&] [git add … && git commit … &&] git push [-u|--force-with-lease] <remote> <branch>'

/** The merge side's agents and the read-only agent types, which go on past a ticket's cap. */
const PAST_CAP = /^agile-merge-review:|:merge-session$|^(Explore|Plan|claude-code-guide|statusline-setup)$/

/**
 * Build work a ticket's cap stops: an implement run or any of its phases, opening a PR, and any agent
 * but the merge side's and the read-only types. The merge train goes on, so open PRs land.
 */
export const isBuildWork = (tool: string, args: Record<string, unknown>) =>
  (tool === 'Skill' && /(^|:)(agile-10-implement|implement-[a-z]+)$/.test(str(args.skill))) ||
  (tool === 'Agent' && !PAST_CAP.test(str(args.subagent_type))) ||
  (tool === 'Bash' && (/\b(?:gh|agile-forge)\s+pr\s+create\b/.test(str(args.command)) || ghApiCalls(str(args.command)).some(c => c.writes && /^\/?repos\/[^/]+\/[^/]+\/pulls$/.test(c.endpoint)))) ||
  mcpName(tool) === 'create_pull_request'

/**
 * The ticket cap: once a ticket's agents cost its cap, no build work starts on it; its open PR still
 * merges and the other tickets go on. A build call is held to the cap of every ticket it names and of
 * the ticket its agent works, and one that names none is held to the branch it opens a PR for. A
 * build call that can be tied to no ticket is refused while any ticket is over its cap, since it
 * could be the one that builds it; the top-level `agile-10-implement` is exempt, because every
 * phase it runs names its ticket.
 */
export type TicketCapInput = {
  /** USD a ticket's agents cost this run (an estimate, from their tokens). */
  cost: (key: string) => number
  /** The `ticketBudgetUsd` option; 0 or less is no cap. */
  cap: number
  /** A person allowed this ticket past its cap. */
  allowed: (key: string) => boolean
  /** The tickets the call names, among those the board knows. */
  named: string[]
  /** The ticket the calling agent works, or the branch's ticket when neither it nor the call names one. */
  own?: string
  /** Every ticket on the board whose cost has reached the cap. */
  capped: string[]
}

export function ticketBudgetDenial(c: TicketCapInput, tool: string, args: Record<string, unknown>): { text: string; tickets: string[]; named: boolean } | undefined {
  if (c.cap <= 0 || !isBuildWork(tool, args)) return undefined
  const keys = [...new Set([...c.named, ...(c.own ? [c.own] : [])])]
  const over = keys.filter(k => c.cost(k) >= c.cap && !c.allowed(k))
  const usd = (n: number) => `$${n.toFixed(2)}`
  if (over.length === 1) {
    const k = over[0]!
    return {
      text: `agile-mods: ticket budget: ${k} cost an estimated ${usd(c.cost(k))} of its ${usd(c.cap)} cap (agile-mods ticketBudgetUsd). Start no build work on it: report ${k} as blocked (BUDGET) and go on with the other tickets; its open PR can still merge.`,
      tickets: over,
      named: true,
    }
  }
  if (over.length > 1) {
    return {
      text: `agile-mods: ticket budget: ${over.map(k => `${k} (${usd(c.cost(k))})`).join(', ')} each cost an estimated ${usd(c.cap)} or more, the cap (agile-mods ticketBudgetUsd). Start no build work naming them: report them as blocked (BUDGET) and go on with the other tickets; their open PRs can still merge.`,
      tickets: over,
      named: true,
    }
  }
  const orchestrator = tool === 'Skill' && /(^|:)agile-10-implement$/.test(str(args.skill))
  const open = c.capped.filter(k => !c.allowed(k))
  if (keys.length === 0 && !orchestrator && open.length) {
    return {
      text: `agile-mods: ticket budget: this call names no ticket, and ${open.join(', ')} ${open.length === 1 ? 'is' : 'are'} over the ${usd(c.cap)} cap (agile-mods ticketBudgetUsd). Name the ticket the work is for (its key in the prompt, or a branch that carries it) so the cap can be checked.`,
      tickets: [],
      named: false,
    }
  }
  return undefined
}

/**
 * The branch a PR-opening call names: `gh pr create --head <branch>` (an `owner:` prefix dropped), a
 * `gh api` field `head=<branch>`, or an MCP `create_pull_request`'s `head`. Undefined when it names
 * none, and the checked-out branch is the one it opens.
 */
export function prHeadOf(tool: string, args: Record<string, unknown>): string | undefined {
  const clean = (b: string | undefined) => b?.replace(/^["']|["']$/g, '').replace(/^[^:\s]+:/, '') || undefined
  if (mcpName(tool) === 'create_pull_request') return clean(typeof args.head === 'string' ? args.head : undefined)
  const command = str(args.command)
  // `-H` is gh pr create's short --head; for `gh api` it is a request header
  const flag = /\b(?:gh|agile-forge)\s+pr\s+create\b/.test(command) ? '--head|-H' : '--head'
  return clean(command.match(new RegExp(`(?:${flag})[ =]+("[^"]+"|'[^']+'|\\S+)`))?.[1] ?? command.match(/\bhead=("[^"]+"|'[^']+'|[^\s&|;]+)/)?.[1])
}

/** A call a guard refused, warned about, or let through on a person's bypass, kept for the console's Guards tab. */
export type Refusal = {
  /** A number no other refusal of the session has: what the Allow once button and /agile-board allow name. */
  id?: number
  at: number
  rule: 'grant' | '3f' | 'push' | 'fix' | 'ticketBudget' | 'side'
  text: string
  agent?: string
  /** Refused (the default), let through by a gate set to warn, or let through on a bypass. */
  kind?: 'warned' | 'bypassed'
  /** What a person can allow, for a refusal a bypass covers. */
  offer?: import('./bypass.ts').Offer
}

export const MAX_REFUSALS = 20

let lastId = 0
/** Keeps a refusal, giving it the next id: an id is never reused, so a new refusal cannot change what an old number allows. */
export const keepRefusal = (list: Refusal[], refusal: Refusal): Refusal[] => [...list, { ...refusal, id: ++lastId }].slice(-MAX_REFUSALS)

/** Which guard wrote a refusal, read from its text. */
export function ruleOf(text: string): Refusal['rule'] {
  if (/where the guards read it|where the 3f gates read it|git's own commands|gh's own commands|gh aliases|override git config/.test(text)) return 'side'
  if (/never pushes to|never force-pushes|names the branch it pushes/.test(text)) return 'push'
  if (/^(agile-mods: )?ticket budget:/.test(text)) return 'ticketBudget'
  if (/fix rounds already|fix-round cap/.test(text)) return 'fix'
  if (/--match-head-commit|expectedHeadSha|merge guard|CI |no review read|pinned head/.test(text)) return '3f'
  return 'grant'
}
