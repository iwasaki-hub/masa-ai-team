import { expect, test } from 'vitest'
import { duration, usagePolicy } from '../src/usage'
const windowFor = (used: number) => ({ used, minutes: 300, resetsAt: null })
test.each([
  [0, true, 1],
  [79, false, 2],
  [80, false, 1],
  [89, true, 1],
  [90, false, 0],
  [91, true, 0],
  [100, false, 0],
] as const)('usage %i eco %s', (used, eco, max) => {
  expect(usagePolicy([windowFor(23), windowFor(used)], eco, 0).maxAgents).toBe(
    max,
  )
})
test('unknown and expired windows require refresh', () => {
  expect(usagePolicy([], true, 0).maxAgents).toBe(0)
  expect(
    usagePolicy([{ ...windowFor(5), resetsAt: 100 }], false, 100000).maxAgents,
  ).toBe(0)
})
test('labels use reported durations', () => {
  expect([300, 10080, 15, null].map(duration)).toEqual([
    '5時間',
    '7日間',
    '15分',
    '利用枠 4',
  ])
})
