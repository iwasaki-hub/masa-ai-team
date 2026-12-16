import { test, expect, afterEach, beforeEach, vi } from 'vitest'
import {
  mkdtemp,
  realpath,
  readFile,
  writeFile,
  rm,
  link,
} from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { prepare, approvals } from '../server/edits.mjs'
let root, api, path, base
const data = {
  agentId: 'builder',
  file: 'App.tsx',
  branch: 'feature/test',
  projectId: 'project',
}
const original = 'one\r\ntwo\r\n'
const answer = JSON.stringify({ before: 'two', after: 'three' })
beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), 'masa-edit-')))
  path = join(root, data.file)
  await writeFile(path, original)
  api = approvals({ target: async () => root })
  base = await prepare(data, root)
})
afterEach(async () => {
  vi.useRealTimers()
  await rm(root, { recursive: true, force: true })
})
test('only the approved diff is applied once and CRLF survives', async () => {
  const p = api.propose(base, answer)
  expect(p.diff).toContain('+three')
  expect(await readFile(path, 'utf8')).toBe(original)
  const decision = {
    ...data,
    action: 'approve',
    token: p.token,
    text: 'ignore',
  }
  await api.decide(decision)
  expect(await readFile(path, 'utf8')).toBe('one\r\nthree\r\n')
  await expect(api.decide(decision)).rejects.toThrow()
})
test.each(['reject', 'expired', 'edited', 'branch', 'project'])(
  'preserve working file on %s',
  async (kind) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const { token } = api.propose(base, answer)
    if (kind === 'expired') vi.setSystemTime(Date.now() + 610000)
    if (kind === 'edited') await writeFile(path, 'manual')
    const request = { ...data, token, action: 'approve' }
    if (kind === 'branch') request.branch = 'other'
    if (kind === 'project') request.projectId = 'other'
    if (kind === 'reject') await api.decide({ ...request, action: 'reject' })
    await expect(api.decide(request)).rejects.toThrow()
    expect(await readFile(path, 'utf8')).toBe(
      kind === 'edited' ? 'manual' : original,
    )
  },
)
test('reject invalid paths, non-builder, linked files and ambiguous replacements', async () => {
  for (const file of [
    '../App.tsx',
    '.git/log.md',
    '/App.tsx',
    'C:/App.tsx',
    '.env',
    'missing.js',
  ])
    await expect(prepare({ ...data, file }, root)).rejects.toThrow()
  await expect(prepare({ ...data, agentId: 'ux' }, root)).rejects.toThrow()
  await link(path, join(root, 'second.tsx'))
  await expect(prepare(data, root)).rejects.toThrow()
  expect(() =>
    api.propose(base, JSON.stringify({ before: 'o', after: 'a' })),
  ).toThrow()
})

test('HTTP proposal and approval use a single final message', async () => {
  const { connectionCheck } = await import('../server/plugin.mjs')
  const { Readable } = await import('node:stream')
  const { EventEmitter } = await import('node:events')
  let handle
  connectionCheck(
    undefined,
    async (_, ms, job) => {
      job.onMessage(answer)
      job.emit({ event: 'delta', text: answer })
      return { status: 'completed' }
    },
    { target: async () => root },
  ).configureServer({
    middlewares: {
      use(fn) {
        handle = fn
      },
    },
  })
  async function request(action, body) {
    const raw = JSON.stringify(body)
    const req = Object.assign(Readable.from([raw]), {
      url: '/__masa/' + action,
      method: 'POST',
      socket: { localAddress: '127.0.0.1', remoteAddress: '127.0.0.1' },
      headers: {
        host: '127.0.0.1:5173',
        origin: 'http://127.0.0.1:5173',
        'x-masa-check': '1',
        'x-masa-confirm': action,
        'content-length': raw.length,
        'content-type': 'application/json',
      },
    })
    let output = ''
    const res = Object.assign(new EventEmitter(), {
      setHeader() {},
      writeHead(n) {
        expect(n).toBe(200)
        return this
      },
      write(s) {
        output += s
      },
      end(s = '') {
        output += s
      },
    })
    await handle(req, res)
    return output
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
  }
  const messages = await request('run', { ...data, prompt: 'replace' })
  const proposal = messages.find((m) => m.event === 'proposal')
  expect(await readFile(path, 'utf8')).toBe(original)
  await request('decision', {
    ...data,
    token: proposal.token,
    action: 'approve',
  })
  expect(await readFile(path, 'utf8')).toBe('one\r\nthree\r\n')
})
test.each(['a\na\n', 'a\r\na\r\n', 'a\na', ''])(
  'append to %j only after approval',
  async (text) => {
    await writeFile(path, text)
    const change = JSON.stringify({ append: 'Masa AI Teamによる動作検証' })
    const p = api.propose(await prepare(data, root), change)
    expect(await readFile(path, 'utf8')).toBe(text)
    await api.decide({ ...data, token: p.token, action: 'approve' })
    expect(await readFile(path, 'utf8')).toBe(
      text +
        (text && !text.endsWith('\n') ? '\n' : '') +
        'Masa AI Teamによる動作検証' +
        (text.includes('\r') ? '\r\n' : '\n'),
    )
    const next = await prepare(data, root)
    expect(() => api.propose(next, change)).toThrow('duplicate')
  },
)

test.each([
  ['A\r\nB\n', 'A\r\nB\n追記\n'],
  ['A\nB\r\n', 'A\nB\r\n追記\r\n'],
  ['A\r\nB\nC', 'A\r\nB\nC\n追記\n'],
  ['\uFEFFA\nB\r\nC', '\uFEFFA\nB\r\nC\r\n追記\r\n'],
])('preserve mixed endings on append %j', async (input, expected) => {
  await writeFile(path, input)
  const p = api.propose(
    await prepare(data, root),
    JSON.stringify({ append: '追記' }),
  )
  expect(await readFile(path, 'utf8')).toBe(input)
  await api.decide({ ...data, token: p.token, action: 'approve' })
  expect(await readFile(path, 'utf8')).toBe(expected)
})
test('replace normalized context without changing surrounding line endings', async () => {
  await writeFile(path, '前\r\nA\nB\r\n後\n')
  const p = api.propose(
    await prepare(data, root),
    JSON.stringify({ before: 'A\nB\n後', after: 'X\nY\n後' }),
  )
  await api.decide({ ...data, token: p.token, action: 'approve' })
  expect(await readFile(path, 'utf8')).toBe('前\r\nX\nY\r\n後\n')
})
