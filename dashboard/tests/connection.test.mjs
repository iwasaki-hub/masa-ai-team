import { test, expect } from 'vitest'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { probe } from '../server/probe.mjs'
import { connectionCheck } from '../server/plugin.mjs'

function mock(account, result) {
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
  })
  const requests = []
  child.stdin.on('data', (data) => {
    const message = JSON.parse(data.toString())
    requests.push(message)
    const id = message.id
    if (!id) return
    const payload =
      id === 1
        ? { result: { userAgent: 'mock' } }
        : id === 2
          ? { result: { account } }
          : result
    globalThis.queueMicrotask(() =>
      child.stdout.write(JSON.stringify({ id, ...payload }) + '\n'),
    )
  })
  child.stdin.on('end', () => child.emit('close'))
  return { start: () => child, requests }
}
test('ChatGPT only exposes usage windows and sends no model requests', async () => {
  const m = mock(
    { type: 'chatgpt', email: 'private' },
    {
      result: {
        rateLimits: {
          primary: {
            usedPercent: 0,
            windowDurationMins: 300,
            resetsAt: 1800000000,
          },
          secondary: { usedPercent: 101 },
          credits: 'private',
        },
      },
    },
  )
  expect(await probe(m.start)).toEqual({
    status: 'chatgpt',
    windows: [{ used: 0, minutes: 300, resetsAt: 1800000000 }],
  })
  expect(m.requests.map((r) => r.method)).toEqual([
    'initialize',
    'initialized',
    'account/read',
    'account/rateLimits/read',
  ])
  expect(m.requests[2].params.refreshToken).toBe(false)
})
test.each([
  [null, 'signedOut'],
  [{ type: 'apiKey' }, 'apiKey'],
  [{ type: 'other' }, 'unsupported'],
])('stop after auth %j', async (account, status) => {
  const m = mock(account)
  expect(await probe(m.start)).toEqual({ status })
  expect(m.requests).toHaveLength(3)
})
test('unavailable usage is not zero or a login failure', async () => {
  const m = mock({ type: 'chatgpt' }, { error: { message: 'private' } })
  expect(await probe(m.start)).toEqual({ status: 'chatgpt', windows: [] })
})
test('timeout without retry', async () => {
  const m = mock(null)
  m.start().stdin.removeAllListeners('data')
  expect(await probe(m.start, 10)).toEqual({ status: 'timeout' })
  expect(m.start().stdin.writableEnded).toBe(true)
})
test('reject nonlocal origins and simultaneous requests', async () => {
  let handle, release
  let calls = 0
  connectionCheck(() => {
    calls++
    return new Promise((resolve) => {
      release = resolve
    })
  }).configureServer({
    middlewares: {
      use(fn) {
        handle = fn
      },
    },
  })
  const req = {
    url: '/__masa/check',
    method: 'POST',
    socket: { localAddress: '127.0.0.1', remoteAddress: '127.0.0.1' },
    headers: {
      host: '127.0.0.1:5173',
      origin: 'http://127.0.0.1:5173',
      'x-masa-check': '1',
    },
  }
  const codes = []
  const res = {
    setHeader() {},
    writeHead(n) {
      codes.push(n)
      return this
    },
    end() {},
  }
  await handle(
    { ...req, headers: { ...req.headers, origin: 'https://example.org' } },
    res,
  )
  await handle({ ...req, method: 'GET' }, res)
  const running = handle(req, res)
  await handle(req, res)
  release({ status: 'signedOut' })
  await running
  expect(codes).toEqual([403, 403, 409, 200])
  expect(calls).toBe(1)
})

test('authenticated probe starts exactly one read-only turn and streams only its answer', async () => {
  const m = mock(
    { type: 'chatgpt' },
    { result: { rateLimits: { primary: { usedPercent: 45 } } } },
  )
  const child = m.start()
  const events = []
  const write = (message) => child.stdout.write(JSON.stringify(message) + '\n')
  child.stdin.on('data', (data) => {
    const { id } = JSON.parse(data.toString())
    if (id === 4)
      write({
        id,
        result: {
          thread: { id: 'thread' },
          sandbox: { type: 'readOnly' },
          modelProvider: 'openai',
        },
      })
    if (id === 5) {
      write({ id, result: { turn: { id: 'turn' } } })
      write({
        method: 'item/agentMessage/delta',
        params: {
          threadId: 'thread',
          turnId: 'turn',
          itemId: 'one',
          delta: 'OK',
        },
      })
      write({
        method: 'turn/completed',
        params: {
          threadId: 'thread',
          turn: { id: 'turn', status: 'completed' },
        },
      })
    }
  })
  const result = await probe(m.start, 1000, {
    prompt: 'test',
    emit: (e) => events.push(e),
    signal: new globalThis.AbortController().signal,
  })
  expect(result.status).toBe('completed')
  expect(events.at(-1)).toEqual({ event: 'delta', text: 'OK' })
  expect(m.requests.filter((r) => r.method === 'turn/start')).toHaveLength(1)
})
test('invalid second window blocks the turn even when first is available', async () => {
  const m = mock(
    { type: 'chatgpt' },
    {
      result: {
        rateLimits: {
          primary: { usedPercent: 1 },
          secondary: { usedPercent: -1 },
        },
      },
    },
  )
  const result = await probe(m.start, 1000, {
    prompt: 'test',
    emit: () => {},
    signal: new globalThis.AbortController().signal,
  })
  expect(result.status).toBe('unknown')
  expect(m.requests.at(-1).method).toBe('account/rateLimits/read')
})
