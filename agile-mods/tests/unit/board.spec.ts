/// <reference path="../bun.d.ts" />
import { describe, expect, test } from 'bun:test'
import { EMPTY, actionableOf, applyJira, markerTargets, nextPageOf, applyPrs, applyRuns, baseBranchOf, ciOf, costOf, cloudIdOf, jqlOf, judged, keysOf, laneRows, leftOf, loadBoard, movesOf, observeStart, parkedOf, pruned, pointsFieldOf, projectsOf, runsOf, sampled, stallsOf, stampCosts, withKeys, type Board } from '../../hooks/state/board.ts'
import { strongTicket, ticketsOfText } from '../../hooks/state/cost.ts'

const SHA = 'c'.repeat(40)
const T0 = Date.parse('2026-10-01T10:00:00Z')
const at = (min: number) => new Date(T0 + min * 60_000).toISOString()
const skill = (b: Board, name: string, now = T0, args = '') => observeStart(b, 'Skill', { skill: name, args }, now)
const FIELD = 'customfield_10016'
const issue = (key: string, over: { status?: string; category?: string; labels?: string[]; points?: number; phases?: string[] } = {}) => ({
  key,
  webUrl: `https://acme.atlassian.net/browse/${key}`,
  fields: {
    summary: `${key} work`,
    status: { name: over.status ?? 'To Do', statusCategory: { key: over.category ?? 'new' } },
    labels: over.labels ?? [],
    ...(over.points !== undefined && { [FIELD]: over.points }),
    comment: { comments: (over.phases ?? []).map(p => ({ body: `🤖 <!-- agile:phase=${p} --> x` })) },
  },
})

describe('dispatch facts', () => {
  test('orchestrator skills set the loop, stage and drain passes', () => {
    let b = skill(EMPTY, 'agile-sprint-drain:agile-sprint-drain')
    expect(b.drain).toEqual({ pass: 0, outcome: 'running' })
    b = skill(b, 'agile-execution:agile-10-implement', T0 + 1)
    b = skill(b, 'agile-merge-review:agile-11-merge-train', T0 + 2)
    b = skill(b, 'agile-execution:agile-10-implement', T0 + 3)
    expect(b.drain?.pass).toBe(2)
    expect(b.passes).toEqual([{ start: T0 + 1, merge: T0 + 2, end: T0 + 3 }, { start: T0 + 3 }])
    expect(b.since).toBe(T0)
  })

  test('a train step dispatched three times for one PR is a stall', () => {
    let b = EMPTY
    for (let i = 0; i < 3; i++) b = observeStart(b, 'Agent', { subagent_type: 'agile-merge-review:pr-reviewer', description: 'review PR #42' })
    expect(b.prs[42]?.step).toBe('3b review')
    expect(stallsOf(b)).toEqual(['PR #42 3b review ×3'])
  })

  test('a merge command marks the step, by gh or any MCP server name', () => {
    expect(observeStart(EMPTY, 'Bash', { command: 'gh pr merge 9 --squash' }).prs[9]?.step).toBe('3f merge')
    expect(observeStart(EMPTY, 'mcp__gh__merge_pull_request', { pullNumber: 9 }).prs[9]?.step).toBe('3f merge')
  })

  test('Jira calls name the ticket keys the next sync reads', () => {
    expect(keysOf('mcp__atlassian__getJiraIssue', { issueIdOrKey: 'VC-4' })).toEqual(['VC-4'])
    expect(keysOf('mcp__x__searchJiraIssuesUsingJql', { jql: 'project = VC' })).toEqual([])
    expect(withKeys(EMPTY, ['VC-4']).order).toEqual(['VC-4'])
  })
})

describe('gh sync', () => {
  const rows = [
    { number: 1, title: 'old', state: 'MERGED', createdAt: at(-600), mergedAt: at(-500), url: 'https://github.com/o/r/pull/1' },
    { number: 5, title: 'VC-3: login', headRefName: 'feature/VC-3-login', headRefOid: SHA, state: 'OPEN', createdAt: at(5), url: 'https://github.com/o/r/pull/5' },
    { number: 6, title: 'VC-4 x', state: 'MERGED', createdAt: at(10), mergedAt: at(20), url: 'https://github.com/o/r/pull/6' },
  ]

  test('open PRs and PRs since the loop started land on their tickets; older history does not', () => {
    const b = applyPrs(skill(EMPTY, 'agile-10-implement'), rows, T0 + 1)
    expect(b.prOrder).toEqual([5, 6])
    expect(b.tickets['VC-3']?.pr).toBe(5)
    expect(b.prs[6]).toMatchObject({ merged: true, step: 'merged', mergedAt: T0 + 20 * 60_000 })
    expect(b.repo).toBe('https://github.com/o/r')
    expect(b.gh).toEqual({ at: T0 + 1 })
  })

  test('runs: the latest per workflow on each sha decides CI', () => {
    const b = applyRuns(EMPTY, [
      { databaseId: 1, headSha: SHA, status: 'completed', conclusion: 'failure', workflowName: 'ci', createdAt: at(1) },
      { databaseId: 2, headSha: SHA, status: 'completed', conclusion: 'success', workflowName: 'ci', createdAt: at(2) },
      { databaseId: 3, headSha: SHA, status: 'in_progress', workflowName: 'e2e', createdAt: at(2) },
      { databaseId: 4, headSha: 'short', status: 'completed' },
    ], 0)
    expect(runsOf(b, SHA.slice(0, 8))?.map(r => r.id)).toEqual([2, 3])
    expect(ciOf(runsOf(b, SHA))).toEqual({ state: 'pending', detail: 'e2e in_progress' })
    expect(ciOf([{ workflow: 'ci', status: 'completed', conclusion: 'skipped' }])).toEqual({ state: 'none' })
    expect(ciOf([{ workflow: 'ci', status: 'completed', conclusion: 'success' }, { workflow: 'docs', status: 'completed', conclusion: 'skipped' }])).toEqual({ state: 'green' })
    expect(ciOf([{ workflow: 'ci', status: 'completed', conclusion: 'cancelled' }]).state).toBe('red')
    expect(ciOf(undefined).state).toBe('none')
  })

  test('a workflow run on both a push and its pull request: the green one does not hide the red one', () => {
    const run = (databaseId: number, event: string, conclusion: string, min: number) => ({ databaseId, headSha: SHA, status: 'completed', conclusion, workflowName: 'ci', event, createdAt: at(min) })
    const b = applyRuns(EMPTY, [run(1, 'push', 'failure', 1), run(2, 'pull_request', 'success', 2)], 0)
    expect(ciOf(runsOf(b, SHA))).toEqual({ state: 'red', detail: 'ci failure' })
    // a later run of the same event replaces it
    expect(ciOf(runsOf(applyRuns(b, [run(3, 'push', 'success', 3)], 0), SHA))).toEqual({ state: 'green' })
  })

  test('PR lanes show the dispatched steps and CI on the head', () => {
    let b = applyPrs(EMPTY, rows.slice(1, 2), 0)
    b = observeStart(b, 'Agent', { subagent_type: 'agile-merge-review:pr-reviewer', description: 'PR #5' })
    b = applyRuns(b, [{ databaseId: 9, headSha: SHA, status: 'completed', conclusion: 'failure', workflowName: 'ci' }], 0)
    expect(laneRows(b)).toEqual([{ pr: 5, key: 'VC-3', cells: ['todo', 'now', 'todo', 'fail', 'todo', 'todo'], ci: 'CI ✖ ci failure' }])
  })
})

describe('Jira sync', () => {
  test('status, points, phase markers, reworks and the needs-info park', () => {
    const answer = { issues: { nodes: [
      issue('VC-3', { status: 'In Progress', category: 'indeterminate', points: 3, phases: ['plan', 'rework', 'implement', 'rework'] }),
      issue('VC-9', { labels: ['needs-info'], points: 2 }),
    ] } }
    const b = applyJira(EMPTY, answer, FIELD, 7)
    expect(b.tickets['VC-3']).toMatchObject({ status: 'In Progress', category: 'indeterminate', phase: 'rework', reworks: 2, points: 3 })
    expect(parkedOf(b)).toEqual(['VC-9 Needs Info'])
    expect(b.site).toBe('https://acme.atlassian.net')
    expect(b.jira).toEqual({ at: 7 })
  })

  test('a sprint search without comments keeps the markers; comment reads rotate over the working tickets', () => {
    const noComment = (key: string, category: string) => ({ key, fields: { status: { name: 'S', statusCategory: { key: category } } } })
    let b = applyJira(EMPTY, { issues: [issue('VC-3', { category: 'indeterminate', phases: ['plan'] })] }, FIELD, 5)
    b = applyJira(b, { issues: [noComment('VC-3', 'indeterminate'), noComment('VC-4', 'new'), noComment('VC-5', 'done'), noComment('VC-6', 'indeterminate')] }, FIELD, 6)
    expect(b.tickets['VC-3']).toMatchObject({ phase: 'plan', reworks: 0, markedAt: 5, status: 'S' })
    b = withKeys(b, ['VC-4'])
    expect(markerTargets(b, 4)).toEqual(['VC-4', 'VC-6', 'VC-3'])
    expect(markerTargets(b, 1)).toEqual(['VC-4'])
  })

  test('the next page token, in either answer shape', () => {
    expect(nextPageOf({ issues: { nodes: [], pageInfo: { hasNextPage: true, endCursor: 'c1' } } })).toBe('c1')
    expect(nextPageOf({ issues: { nodes: [], pageInfo: { hasNextPage: false, endCursor: 'c1' } } })).toBeUndefined()
    expect(nextPageOf({ issues: [], nextPageToken: 't2' })).toBe('t2')
    expect(nextPageOf({ issues: [], nextPageToken: 't2', isLast: true })).toBeUndefined()
  })

  test('a key that is not only a key never reaches the JQL', () => {
    expect(keysOf('mcp__atlassian__getJiraIssue', { issueIdOrKey: 'VC-1) OR project = X' })).toEqual([])
  })

  test('the JQL covers the known projects open sprints and every known key', () => {
    expect(jqlOf(EMPTY)).toBeUndefined()
    const b = applyPrs(withKeys(EMPTY, ['VC-3']), [{ number: 2, title: 'OPS-1 fix', state: 'OPEN' }], 0)
    expect(projectsOf(b)).toEqual(['VC', 'OPS'])
    expect(jqlOf(b)).toBe('(project in (VC, OPS) AND sprint in openSprints()) OR key in (VC-3, OPS-1)')
  })

  test('a complete Jira read drops the past sprint: tickets it did not return and their closed PRs', () => {
    let b = applyJira(EMPTY, { issues: [issue('OLD-1', { status: 'Done', category: 'done' }), issue('NEW-1')] }, FIELD, T0)
    b = withKeys(b, ['OLD-1'])
    b = applyPrs(b, [
      { number: 5, title: 'OLD-1', state: 'MERGED', createdAt: at(-60), mergedAt: at(-50) },
      { number: 6, title: 'NEW-1', state: 'OPEN', createdAt: at(1) },
    ], T0)
    expect(jqlOf(b)).not.toContain('OLD-1')
    const next = pruned(b, new Set(['NEW-1']))
    expect(next.order).toEqual(['NEW-1'])
    expect(next.prOrder).toEqual([6])
    expect(applyPrs(next, [{ number: 5, title: 'OLD-1', state: 'MERGED', createdAt: at(-60), mergedAt: at(-50) }], T0).prOrder).toEqual([6])
    expect(pruned(b, new Set())).toBe(b)
    // a key named during the read, and a done ticket with an open PR, stay
    const racing = withKeys(next, ['LATE-1'])
    expect(pruned(racing, new Set(['NEW-1'])).order).toEqual(['NEW-1', 'LATE-1'])
    const openDone = applyPrs(applyJira(next, { issues: [issue('OLD-3', { status: 'Done', category: 'done' })] }, FIELD, T0), [{ number: 7, title: 'OLD-3', state: 'OPEN' }], T0)
    expect(jqlOf(openDone)).toContain('OLD-3')
    expect(pruned(openDone, new Set(['NEW-1'])).order).toContain('OLD-3')
  })

  test('config: base-branch, bold or in backquotes; a mention without a value is none', () => {
    expect(baseBranchOf('- **`base-branch`**: `develop`')).toBe('develop')
    expect(baseBranchOf('- base-branch: release/2.x')).toBe('release/2.x')
    expect(baseBranchOf('the base-branch is up to you')).toBeUndefined()
  })

  test('config: the points field and cloudId from AGENTS.md text', () => {
    const config = '## Skill configuration\n- **`cloudId`**: `1a2b3c4d-1111-2222-3333-444455556666`\n- story-points-field: `customfield_10028`'
    expect(cloudIdOf(config)).toBe('1a2b3c4d-1111-2222-3333-444455556666')
    expect(cloudIdOf('cloudId: https://acme.atlassian.net')).toBe('https://acme.atlassian.net')
    expect(pointsFieldOf(config)).toBe('customfield_10028')
  })
})

describe('burndown and drain outcome', () => {
  const sprint = (left: string[], done: string[] = [], base: Board = EMPTY) =>
    applyJira(base, { issues: [...left.map(k => issue(k, { points: 2 })), ...done.map(k => issue(k, { points: 3, status: 'Done', category: 'done' }))] }, FIELD, T0)

  test('work left counts Jira done and merged PRs as done, in points when every ticket has them', () => {
    let b = sprint(['VC-1', 'VC-2'], ['VC-3'])
    expect(leftOf(b)).toEqual({ left: 4, done: 3, total: 7, unit: 'points' })
    b = applyPrs(b, [{ number: 8, title: 'VC-1', state: 'MERGED', mergedAt: at(1) }], T0)
    expect(leftOf(b).left).toBe(2)
    b = sampled(sampled(b, 1), 2)
    expect(b.burn).toEqual([{ at: 1, left: 2, total: 7, done: 5 }])
  })

  test('parked work is in the total and neither left nor done', () => {
    const b = sprint(['VC-1', 'VC-2'], ['VC-3'])
    const parked = { ...b, tickets: { ...b.tickets, 'VC-1': { ...b.tickets['VC-1']!, parked: 'needs-info' as const } } }
    const { left, done, total } = leftOf(parked)
    expect(left + done).toBeLessThan(total)
    expect(done).toBe(leftOf(b).done)
  })

  test('a new drain starts a fresh board: last sprint tickets, PRs and runs are dropped, site and repo kept', () => {
    let old = applyPrs(sprint(['OLD-1'], ['OLD-2']), [{ number: 9, title: 'OLD-1', state: 'OPEN', url: 'https://github.com/o/r/pull/9' }], T0)
    expect(old.order).toEqual(['OLD-1', 'OLD-2'])
    old = { ...old, drain: { pass: 3, outcome: 'DRAINED' } }
    const next = skill(old, 'agile-sprint-drain', T0 + 99)
    expect(next.order).toEqual([])
    expect(next.prOrder).toEqual([])
    expect(next.site).toBe(old.site)
    expect(next.repo).toBe(old.repo)
    expect(next.since).toBe(T0 + 99)
    expect(jqlOf(next)).toBeUndefined()
    // resuming a running drain keeps its board
    const running = skill(sprint(['VC-1'], [], skill(EMPTY, 'agile-sprint-drain')), 'agile-sprint-drain', T0 + 5)
    expect(running.order).toEqual(['VC-1'])
    // and so does re-invoking a STUCK one
    const stuck = skill({ ...running, drain: { pass: 2, outcome: 'STUCK' } }, 'agile-sprint-drain', T0 + 6)
    expect(stuck.order).toEqual(['VC-1'])
  })

  test('a new drain, or a past sprint leaving, does not clear what a ticket cost', () => {
    const cost = { usd: 6, build: 6, merge: 0, ms: 0, firstAt: 0 }
    const spent: Board = { ...sprint(['VC-1', 'VC-2']), unattributed: 2 }
    spent.tickets['VC-1'] = { ...spent.tickets['VC-1']!, cost }
    const next = skill(spent, 'agile-sprint-drain', T0 + 99)
    expect(next.order).toEqual([])
    expect(costOf(next, 'VC-1')).toBe(6)
    expect(next.unattributed).toBe(2)
    // back on the board, it has its cost again, counted once
    const back = withKeys(next, ['VC-1'])
    expect(back.tickets['VC-1']!.cost).toEqual(cost)
    expect(back.carried).toEqual({})
    expect(costOf(pruned(spent, new Set(['VC-2'])), 'VC-1')).toBe(6)
  })

  test('DRAINED once Jira answered and nothing is actionable; never from answer text', () => {
    let b = skill(sprint([], ['VC-3'], skill(EMPTY, 'agile-sprint-drain')), 'agile-10-implement', T0)
    b = judged(b, T0 + 5, false)
    expect(b.drain?.outcome).toBe('DRAINED')
    expect(b.passes?.at(-1)?.end).toBe(T0 + 5)
    const open = applyPrs(skill(sprint([], ['VC-3'], skill(EMPTY, 'agile-sprint-drain')), 'agile-10-implement', T0), [{ number: 4, title: 'VC-3', state: 'OPEN' }], T0)
    expect(actionableOf(open)).toBe(1)
    expect(judged(open, T0 + 5, false).drain?.outcome).toBe('running')
  })

  test('STUCK when the session goes idle with work left and a pass that moved nothing; acting again resumes', () => {
    let b = skill(sprint(['VC-1'], [], skill(EMPTY, 'agile-sprint-drain')), 'agile-10-implement', T0)
    expect(judged(b, T0 + 9, false).drain?.outcome).toBe('running')
    b = judged(b, T0 + 9, true)
    expect(b.drain?.outcome).toBe('STUCK')
    expect(observeStart(b, 'Bash', { command: 'ls' }).drain?.outcome).toBe('running')
    const waiting = applyRuns(applyPrs(skill(sprint(['VC-1'], [], skill(EMPTY, 'agile-sprint-drain')), 'agile-10-implement', T0), [{ number: 3, title: 'VC-1', state: 'OPEN', headRefOid: SHA, createdAt: at(-5) }], T0), [{ databaseId: 1, headSha: SHA, status: 'in_progress', workflowName: 'ci' }], T0)
    expect(judged(waiting, T0 + 9, true).drain?.outcome).toBe('running')
    const moved = applyPrs(skill(sprint(['VC-1'], [], skill(EMPTY, 'agile-sprint-drain')), 'agile-10-implement', T0), [{ number: 3, title: 'VC-1', state: 'OPEN', createdAt: at(1) }], T0)
    expect(judged(moved, T0 + 120_000, true).drain?.outcome).toBe('running')
    expect(movesOf(moved, moved.passes!.at(-1)!, T0 + 120_000)).toEqual({ built: 1, merged: 0 })
  })

  test('costs are stamped once per pass boundary', () => {
    let b: Board = { ...EMPTY, passes: [{ start: 0, end: 5 }, { start: 5 }] }
    b = stampCosts(b, 2)
    expect(b.passes).toEqual([{ start: 0, end: 5, cost0: 2, cost1: 2 }, { start: 5, cost0: 2 }])
    expect(stampCosts(b, 3)).toBe(b)
  })

  test('a stored board from an older version loads', () => {
    expect(loadBoard({ order: ['VC-1'], tickets: { 'VC-1': { key: 'VC-1' } } })?.prs).toEqual({})
    expect(loadBoard({ nope: 1 })).toBeUndefined()
  })
})

describe('drain passes under dispatch=session', () => {
  const drain = () => observeStart(EMPTY, 'Skill', { skill: 'agile-sprint-drain:agile-sprint-drain' }, 1)
  const build = { subagent_type: 'agile-sprint-drain:build-session', description: 'build VC-1' }
  const merge = { subagent_type: 'agile-sprint-drain:merge-session', description: 'merge' }

  test('the dispatches are the passes: build opens one, merge marks it, the next build opens the next', () => {
    let b = observeStart(drain(), 'Agent', build, 2)
    expect(b).toMatchObject({ drain: { pass: 1, outcome: 'running' }, stage: 'build', loop: 'drain' })
    expect(b.passes).toEqual([{ start: 2, armed: true }])
    b = observeStart(b, 'Agent', merge, 5)
    expect(b.passes).toEqual([{ start: 2, armed: true, merge: 5 }])
    expect(b.stage).toBe('merge')
    b = observeStart(b, 'Agent', build, 9)
    expect(b.drain).toMatchObject({ pass: 2 })
    expect(b.passes).toEqual([{ start: 2, armed: true, merge: 5, end: 9 }, { start: 9, armed: true }])
  })

  test('a second build session before any merge joins the pass; the session\'s own skill call is not another pass', () => {
    let b = observeStart(observeStart(drain(), 'Agent', build, 2), 'Agent', build, 3)
    expect(b.passes).toHaveLength(1)
    expect(b.drain).toMatchObject({ pass: 1 })
    b = observeStart(b, 'Skill', { skill: 'agile-execution:agile-10-implement' }, 4)
    expect(b.passes).toEqual([{ start: 2, armed: false }])
    expect(b.drain).toMatchObject({ pass: 1 })
    // once the dispatch's own call has been seen, a phase-mode call opens a pass as before
    b = observeStart(b, 'Skill', { skill: 'agile-execution:agile-10-implement' }, 6)
    expect(b.passes).toHaveLength(2)
    b = observeStart(b, 'Skill', { skill: 'agile-merge-review:agile-11-merge-train' }, 7)
    expect(b.passes!.at(-1)!.merge).toBe(7)
  })

  test('a dispatch outside a running drain is not a pass', () => {
    expect(observeStart(EMPTY, 'Agent', build, 2).passes).toBeUndefined()
  })
})

describe('a PR that delivers several tickets', () => {
  const row = { number: 7, headRefName: 'feature/VC-1-alerts', title: '[VC-1] [VC-2] [VC-3] alert rules, UTF-8 names', state: 'OPEN', additions: 200, deletions: 100 }

  test('every ticket the title names points to it; a word shaped like a key does not', () => {
    const b = applyPrs(withKeys(EMPTY, ['VC-1', 'VC-2', 'VC-3', 'VC-9']), [row], 0)
    expect(b.prs[7]).toMatchObject({ key: 'VC-1', keys: ['VC-1', 'VC-2', 'VC-3'] })
    expect(['VC-1', 'VC-2', 'VC-3'].map(k => b.tickets[k]!.pr)).toEqual([7, 7, 7])
    expect(b.tickets['VC-9']!.pr).toBeUndefined()
    expect(b.tickets['UTF-8']).toBeUndefined()
  })

  test('it is on the board when only its second ticket is', () => {
    expect(applyPrs(withKeys(EMPTY, ['VC-2']), [{ ...row, state: 'MERGED' }], 0).prs[7]).toBeDefined()
  })

  test('work named by the PR alone is shared by its tickets, and moves no cost to the first one', () => {
    const b = applyPrs(withKeys(EMPTY, ['VC-1', 'VC-2', 'VC-3']), [row], 0)
    expect(ticketsOfText(b, 'review PR #7')).toEqual(['VC-1', 'VC-2', 'VC-3'])
    expect(strongTicket(b, 'Bash', { command: 'gh pr merge 7 --squash' })).toBeUndefined()
  })
})
