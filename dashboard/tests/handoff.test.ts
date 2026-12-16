import { test, expect } from 'vitest'
import { agents } from '../src/agents'
import { draft, successor, historyKey } from '../src/handoff'
test.each(agents)(
  'different recipient and bounded draft for $character',
  (from) => {
    const to = successor(from)
    expect(to.id).not.toBe(from.id)
    const text = draft(
      { from, request: '依頼'.repeat(1000), content: '📷'.repeat(3000) },
      to,
    )
    expect(text.length).toBeLessThanOrEqual(2000)
    expect(text).toContain(from.character)
    expect(text).toContain('省略')
    expect(decodeURIComponent(encodeURIComponent(text))).toBe(text)
  },
)
test('independent history per branch and project', () => {
  expect(
    new Set([
      historyKey('a', 'main'),
      historyKey('a', 'dev'),
      historyKey('b', 'main'),
    ]).size,
  ).toBe(3)
})
