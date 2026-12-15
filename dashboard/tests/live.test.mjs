import { test, expect } from 'vitest'
import { liveSession } from '../server/live.mjs'
function setup() {
  const sent = [],
    events = [],
    ends = []
  const session = liveSession(
    { prompt: '概要', emit: (e) => events.push(e) },
    (r) => sent.push(r),
    (s) => ends.push(s),
  )
  return { sent, events, ends, ...session }
}
test.each(
  [
    [],
    [{ used: 90 }],
    [{ used: 5 }, { used: 99 }],
    [{ used: 10, resetsAt: 1 }],
  ].map((w) => ({ w })),
)('block missing, exhausted or expired usage %j', ({ w }) => {
  const s = setup()
  s.start(w)
  expect(s.sent).toHaveLength(0)
  expect(s.ends).toHaveLength(1)
})
function begin(s) {
  s.start([{ used: 89 }])
  s.handle({
    id: 4,
    result: {
      thread: { id: 't' },
      sandbox: { type: 'readOnly' },
      modelProvider: 'openai',
    },
  })
  s.handle({ id: 5, result: { turn: { id: 'a' } } })
}
test('read only turn and scoped events', () => {
  const s = setup()
  begin(s)
  expect(s.sent.map((x) => x.method)).toEqual(['thread/start', 'turn/start'])
  expect(s.sent[1].params.sandboxPolicy.type).toBe('readOnly')
  const params = { threadId: 't', turnId: 'a', itemId: 'i', delta: '返答' }
  s.handle({
    method: 'item/agentMessage/delta',
    params: { ...params, threadId: 'other' },
  })
  s.handle({ method: 'item/agentMessage/delta', params })
  s.handle({
    method: 'item/completed',
    params: {
      ...params,
      item: { type: 'agentMessage', id: 'i', text: '返答' },
    },
  })
  s.handle({
    method: 'turn/completed',
    params: { threadId: 't', turn: { id: 'a', status: 'completed' } },
  })
  expect(
    s.events
      .filter((x) => x.event === 'delta')
      .map((x) => x.text)
      .join('')
      .trim(),
  ).toBe('返答')
  expect(s.ends).toEqual(['completed'])
})
test('stop interrupts the current turn', () => {
  const s = setup()
  begin(s)
  s.stop()
  expect(s.sent.at(-1)).toEqual({
    id: 6,
    method: 'turn/interrupt',
    params: { threadId: 't', turnId: 'a' },
  })
})
test('refuse unexpected write permissions', () => {
  const s = setup()
  s.start([{ used: 1 }])
  s.handle({
    id: 4,
    result: {
      thread: { id: 't' },
      sandbox: { type: 'workspaceWrite' },
      modelProvider: 'openai',
    },
  })
  expect(s.ends).toEqual(['failed'])
  expect(s.sent).toHaveLength(1)
})
