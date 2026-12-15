import { test, expect } from 'vitest'
import {
  mkdtemp,
  mkdir,
  writeFile,
  rm,
  realpath,
  rename,
} from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { registry } from '../server/projects.mjs'
import { liveSession } from '../server/live.mjs'
test('register, reload, refuse drift, and unregister without deleting files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'masa-'))
  try {
    const path = join(root, '開発 repo')
    const dir = join(root, 'config')
    const r = registry(dir)
    await expect(r.update({ action: 'add', path: '../repo' })).rejects.toThrow()
    await expect(r.update({ action: 'add', path: root })).rejects.toThrow()
    await mkdir(join(path, '.git'), { recursive: true })
    const head = join(path, '.git', 'HEAD')
    await writeFile(head, 'ref: refs/heads/feature/demo\n')
    const { selected } = await r.update({ action: 'add', path })
    expect((await r.update({ action: 'add', path })).projects).toHaveLength(2)
    expect(await registry(dir).target(selected, 'feature/demo')).toBe(
      await realpath(path),
    )
    await expect(r.target(path, 'feature/demo')).rejects.toThrow()
    await writeFile(head, 'ref: refs/heads/main')
    await expect(r.target(selected, 'feature/demo')).rejects.toThrow()
    await rename(path, join(root, 'moved'))
    expect((await r.update({ action: 'list' })).projects[1].branch).toBeNull()
    await r.update({ action: 'remove', key: selected })
    await rename(join(root, 'moved'), path)
    await expect(r.target(selected, 'main')).rejects.toThrow()
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
test.each([true, false])(
  'verify cwd before sending prompt, match=%s',
  (match) => {
    const cwd = tmpdir()
    const sent = []
    const session = liveSession(
      { prompt: 'test', emit: () => {}, cwd },
      (m) => sent.push(m),
      () => {},
    )
    session.start([{ used: 4 }])
    expect(sent[0].params.cwd).toBe(cwd)
    session.handle({
      id: 4,
      result: {
        cwd: match ? cwd : join(cwd, 'other'),
        thread: { id: 't' },
        modelProvider: 'openai',
        sandbox: { type: 'readOnly' },
      },
    })
    if (match) expect(sent[1].params.cwd).toBe(cwd)
    else expect(sent).toHaveLength(1)
  },
)
