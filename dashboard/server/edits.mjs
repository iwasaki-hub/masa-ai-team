import {
  lstat,
  readFile,
  realpath,
  rename,
  writeFile,
  unlink,
  chmod,
} from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { Buffer } from 'node:buffer'
import { createPatch } from 'diff'

async function snapshot(root, file) {
  if (
    typeof file !== 'string' ||
    file.length > 300 ||
    !/\.(tsx?|jsx?|css|md|vue|svelte)$/i.test(file)
  )
    throw Error()
  let path = root
  const parts = file.split('/')
  let stat
  for (const part of parts) {
    if (
      !/^[\p{L}\p{N}_@()+-][\p{L}\p{N}_. @()+-]*$/u.test(part) ||
      /[. ]$/.test(part) ||
      /^(node_modules|dist|build|vendor|con|nul|aux|prn|com\d|lpt\d)(\.|$)/i.test(
        part,
      )
    )
      throw Error()
    path = join(path, part)
    stat = await lstat(path)
    if (stat.isSymbolicLink()) throw Error()
  }
  if (
    !stat.isFile() ||
    stat.nlink !== 1 ||
    stat.size > 131072 ||
    (await realpath(path)) !== path
  )
    throw Error()
  const bytes = await readFile(path)
  const text = bytes.toString('utf8')
  if (!Buffer.from(text).equals(bytes) || text.includes('\0')) throw Error()
  return { path, text, mode: stat.mode }
}
export async function prepare(data, root) {
  if (data.agentId !== 'builder') throw Error()
  const { file, projectId, branch } = data
  const { text } = await snapshot(root, file)
  return { file, projectId, branch, root, text }
}

export function approvals(projects) {
  const pending = new Map()
  function propose(base, answer) {
    const change = JSON.parse(
      answer
        .trim()
        .replace(/^\x60{3}(?:json)?\s*/i, '')
        .replace(/\s*\x60{3}$/, ''),
    )
    const normalize = (s) => s.replace(/\r\n/g, '\n')
    const source = normalize(base.text)
    const append = Object.hasOwn(change, 'append')
    const { before } = change
    const after = append ? change.append : change.after
    if (
      typeof after !== 'string' ||
      after.length > 16000 ||
      after.includes('\0') ||
      /\r(?!\n)/.test(after)
    )
      throw Error()
    if (base.text.includes('\r\n') && /(^|[^\r])\n/.test(base.text))
      throw Error('mixed')
    let updated
    if (append) {
      if (Object.keys(change).length !== 1 || !after.trim()) throw Error()
      const addition = normalize(after)
      if (source.trimEnd().endsWith(addition.trimEnd()))
        throw Error('duplicate')
      updated =
        source +
        (source && !source.endsWith('\n') ? '\n' : '') +
        addition +
        (addition.endsWith('\n') ? '' : '\n')
    } else {
      if (typeof before !== 'string' || !before) throw Error()
      const old = normalize(before)
      const i = source.indexOf(old)
      if (i < 0 || source.lastIndexOf(old) !== i) throw Error('mismatch')
      if (old === normalize(after)) throw Error('unchanged')
      updated =
        source.slice(0, i) + normalize(after) + source.slice(i + old.length)
    }
    if (!updated.trim() || /[\u202a-\u202e\u2066-\u2069]/u.test(updated))
      throw Error()
    const token = randomUUID()
    const diff = createPatch(base.file, source, updated)
    const text = base.text.includes('\r\n')
      ? updated.replaceAll('\n', '\r\n')
      : updated
    if (Buffer.byteLength(text) > 131072) throw Error()
    if (pending.size >= 16) pending.delete(pending.keys().next().value)
    pending.set(token, { base, text, expires: Date.now() + 600000 })
    return { event: 'proposal', token, diff, file: base.file }
  }
  async function decide({ token, action, projectId, branch }) {
    const item = pending.get(token)
    pending.delete(token)
    if (!item || item.expires <= Date.now()) throw Error()
    const { base, text } = item
    if (action === 'reject') return { applied: false }
    if (
      action !== 'approve' ||
      projectId !== base.projectId ||
      branch !== base.branch
    )
      throw Error()
    async function verify() {
      if ((await projects.target(projectId, branch)) !== base.root)
        throw Error()
      const current = await snapshot(base.root, base.file)
      if (current.text !== base.text) throw Error()
      return current
    }
    const { path, mode } = await verify()
    const tmp = join(dirname(path), '.masa-' + randomUUID() + '.tmp')
    await writeFile(tmp, text, { flag: 'wx', mode: 0o600 })
    try {
      await chmod(tmp, mode & 0o777)
      await verify()
      await rename(tmp, path)
    } finally {
      await unlink(tmp).catch(() => {})
    }
    return { applied: true, file: base.file, at: new Date().toISOString() }
  }
  return { propose, decide }
}
