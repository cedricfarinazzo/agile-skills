/// <reference path="../bun.d.ts" />
import { beforeEach, describe, expect, test } from 'bun:test'
import { Glob } from 'bun'
import { guardsBefore, guardsReset, guardsStart } from '../../hooks/guards.ts'
import { mergeFormProblem, mergeTargetOf } from '../../hooks/state/guards.ts'
import { fakeHost } from './fake-host.ts'

// Every git and gh command the skills write, run through the guards inside a loop: a guard that
// refused one would stall the step that runs it. `<placeholder>` and `[optional]` parts are filled.
const ROOT = `${import.meta.dir}/../../..`

async function skillCommands(): Promise<[string, string][]> {
  const found = new Map<string, string>()
  const files = [...new Glob('*/skills/*/SKILL.md').scanSync(ROOT), ...new Glob('*/skills/*/references/*.md').scanSync(ROOT)]
  for (const file of files) {
    const text = await Bun.file(`${ROOT}/${file}`).text()
    const spans = [...text.matchAll(/`([^`\n]+)`/g)].map(m => m[1]!)
    const fenced = [...text.matchAll(/```(?:bash|sh)?\n([\s\S]*?)```/g)].flatMap(m => m[1]!.split('\n'))
    for (const line of [...spans, ...fenced].map(x => x.trim())) {
      // a line with an ellipsis is prose about a command, not one
      if (/^(\w+=\S+\s+)*(git|gh)\s/.test(line) && !line.includes('…')) found.set(line.replace(/<n>/gi, '7').replace(/<[^>]*sha>/g, 'a'.repeat(40)).replace(/<[^>]*>/g, 'x').replace(/\[[^\]]*\]/g, ''), file)
    }
  }
  return [...found]
}

describe('the skills\' own commands pass the guards', () => {
  beforeEach(() => guardsReset())

  test('no git or gh command a skill writes is refused inside a loop', async () => {
    const commands = await skillCommands()
    // the corpus is real: the train's pushes and its remote branch cleanup are in it
    expect(commands.length).toBeGreaterThan(80)
    expect(commands.some(([c]) => c.startsWith('git push origin --delete'))).toBe(true)
    const base = fakeHost({ agents: [{ id: 'f1', type: 'agile-merge-review:fix-until-satisfied' }] }).host
    const host = { ...base, prOfBranch: async () => null, branch: async () => 'feature', pushBranch: async () => 'feature' }
    await guardsStart(host, '/repo')
    await guardsBefore(host, 'Skill', { skill: 'agile-sprint-drain' }, undefined)
    const refused: string[] = []
    for (const [command, file] of commands) {
      // a merge is held by the 3f gates, checked below
      if (command.startsWith('gh pr merge')) continue
      for (const agent of ['f1', undefined]) {
        const deny = await guardsBefore(host, 'Bash', { command }, agent)
        if (deny) refused.push(`${file}: ${command} -> ${deny}`)
      }
    }
    expect(refused).toEqual([])
  })

  test('every merge a skill writes is one the 3f gates read: one PR by number, with its head pinned', async () => {
    const merges = (await skillCommands()).map(([c]) => c).filter(c => /^gh pr merge\s+\S/.test(c))
    expect(merges.length).toBeGreaterThan(0)
    for (const command of merges) {
      expect(mergeFormProblem(command)).toBeUndefined()
      expect(mergeTargetOf('Bash', { command })).toEqual({ pr: 7, head: 'a'.repeat(40) })
    }
  })
})
