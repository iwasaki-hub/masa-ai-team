import { liveSession } from './live.mjs'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { setTimeout, clearTimeout } from 'node:timers'

// No client-supplied path, arguments or RPC methods.
function launch() {
  const win = process.platform === 'win32'
  const env = { ...process.env }
  for (const key of Object.keys(env)) {
    if (
      /^(OPENAI_API_KEY|CODEX_API_KEY|OPENAI_ORG_ID|OPENAI_PROJECT_ID)$/i.test(
        key,
      )
    )
      delete env[key]
  }
  // npm installs codex.cmd on Windows. Resolve via PATH, never the project directory.
  if (win) env.NoDefaultCurrentDirectoryInExePath = '1'
  return spawn(
    win ? resolve(process.env.SystemRoot, 'System32', 'cmd.exe') : 'codex',
    win
      ? ['/d', '/c', 'codex app-server --listen stdio://']
      : ['app-server', '--listen', 'stdio://'],
    { env, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] },
  )
}

function limits(result) {
  return ['primary', 'secondary'].flatMap((key) => {
    const window = result?.rateLimits?.[key]
    if (
      !Number.isFinite(window?.usedPercent) ||
      window.usedPercent < 0 ||
      window.usedPercent > 100
    )
      return []
    const mins = window.windowDurationMins
    const reset = window.resetsAt
    return [
      {
        used: window.usedPercent,
        resetsAt:
          Number.isSafeInteger(reset) && reset > 0 && reset < 1e11
            ? reset
            : null,
        minutes: Number.isSafeInteger(mins) && mins > 0 ? mins : null,
      },
    ]
  })
}

export function probe(start = launch, timeout = 15000, job) {
  return new Promise((resolveResult) => {
    let child
    try {
      child = start()
    } catch {
      resolveResult({ status: 'offline' })
      return
    }
    const lines = createInterface({ input: child.stdout })
    let next = 1
    let finished = false
    const session = job && liveSession(job, send, finish)
    const cancel = () => finish('cancelled')
    job?.signal.addEventListener('abort', cancel, { once: true })
    const timer = setTimeout(() => finish('timeout'), timeout)
    function finish(status, windows = []) {
      if (finished) return
      finished = true
      job?.signal.removeEventListener('abort', cancel)
      if (status === 'timeout' || status === 'cancelled') session?.stop()
      clearTimeout(timer)
      lines.close()
      child.stdin.end()
      // EOF closes the server normally. Bound shutdown even for a stuck CLI.
      const stop = setTimeout(() => {
        if (child.exitCode !== null || child.signalCode !== null || !child.pid)
          return
        if (process.platform === 'win32') {
          spawn(
            resolve(process.env.SystemRoot, 'System32', 'taskkill.exe'),
            ['/PID', String(child.pid), '/T', '/F'],
            { windowsHide: true, stdio: 'ignore' },
          ).on('error', () => child.kill())
        } else child.kill('SIGKILL')
      }, 1000)
      child.once('close', () => clearTimeout(stop))
      resolveResult(
        !job && next === 3 ? { status: 'chatgpt', windows } : { status },
      )
    }
    function send(message) {
      child.stdin.write(JSON.stringify(message) + '\n')
    }
    child.once('error', () => finish('offline'))
    child.stdin.on('error', () => finish('offline'))
    child.once('close', () => finish('offline'))
    lines.on('line', (line) => {
      if (finished) return
      let reply
      try {
        reply = JSON.parse(line)
      } catch {
        return
      }
      if (!reply) return
      if (next === 4) return session.handle(reply)
      if (reply?.id !== next || reply.method) return
      if (reply.error || !reply.result) return finish('failed')
      if (next === 1) {
        next = 2
        send({ method: 'initialized' })
        send({ id: 2, method: 'account/read', params: { refreshToken: false } })
      } else if (next === 2) {
        const account = reply.result.account
        if (account === null) return finish('signedOut')
        if (account?.type !== 'chatgpt')
          return finish(account?.type === 'apiKey' ? 'apiKey' : 'unsupported')
        next = 3
        send({
          id: 3,
          method: 'account/rateLimits/read',
          params: { excludeResetCreditDetails: true },
        })
      } else if (session) {
        next = 4
        const windows = limits(reply.result)
        const raw = reply.result.rateLimits
        if (
          windows.length !==
          [raw?.primary, raw?.secondary].filter(Boolean).length
        )
          return finish('unknown')
        session.start(windows)
      } else finish('chatgpt', limits(reply.result))
    })
    send({
      id: 1,
      method: 'initialize',
      params: {
        clientInfo: {
          name: 'masa_team_check',
          title: 'Masa Team',
          version: '0.1.0',
        },
      },
    })
  })
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const result = await probe()
  process.stdout.write(JSON.stringify(result) + '\n')
  if (result.status !== 'chatgpt') process.exitCode = 1
}
