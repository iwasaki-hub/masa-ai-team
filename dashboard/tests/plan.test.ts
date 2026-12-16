import { expect, it } from 'vitest'
import { assignment, planning, parsePlan } from '../src/plan'
const step = { agent: 'ux', task: '画面確認' }
it('validates plan length, roles and task boundaries', () => {
  expect(parsePlan(JSON.stringify([step]))[0].member.character).toBe('MUSE')
  for (const bad of [
    [],
    [step, step],
    [step, { ...step, agent: 'builder' }, { ...step, agent: 'quality' }],
    [{ ...step, file: 'a' }],
    [{ ...step, agent: 'product' }],
    [{ ...step, task: ' ' }],
    [{ ...step, task: 'x'.repeat(201) }],
  ])
    expect(() => parsePlan(JSON.stringify(bad))).toThrow()
})
it('limits prompts including handoff', () => {
  expect(planning('a'.repeat(600)).length).toBeLessThan(2000)
  expect(
    assignment('a'.repeat(600), 'b'.repeat(200), 'c'.repeat(3000)).length,
  ).toBeLessThan(2000)
})
