import {
  realpath,
  lstat,
  readFile,
  mkdir,
  writeFile,
  rename,
} from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve, parse, basename, isAbsolute } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import process from 'node:process'

function id(path) {
  return createHash('sha256').update(path).digest('hex')
}
async function canonical(path) {
  if (
    typeof path !== 'string' ||
    !isAbsolute(path) ||
    /^[\\/]{2}|\p{Cc}/u.test(path)
  )
    throw Error()
  if (process.platform === 'win32' && !/^[a-z]:[\\/]/i.test(path)) throw Error()
  const root = await realpath(path)
  if (
    root === parse(root).root ||
    root === homedir() ||
    !(await lstat(root)).isDirectory()
  )
    throw Error()
  return root
}
// Read HEAD directly so registration cannot invoke project Git hooks.
async function inspect(path, local = false) {
  const root = await canonical(path)
  if (root !== path) throw Error()
  const git = join(local ? resolve(root, '..') : root, '.git')
  let branch = 'Git 情報なし'
  try {
    if (!(await lstat(git)).isDirectory()) throw Error()
    const head = join(git, 'HEAD')
    const stat = await lstat(head)
    if (!stat.isFile() || stat.size > 4096) throw Error()
    const ref = (await readFile(head, 'utf8')).trim()
    if (/^ref: refs\/heads\/[^\s\p{C}]+$/u.test(ref)) branch = ref.slice(16)
    else if (/^[a-f0-9]{40,64}$/i.test(ref))
      branch = 'HEAD @ ' + ref.slice(0, 8)
    else throw Error()
  } catch {
    if (!local) throw Error()
  }
  return {
    id: local ? 'dashboard' : id(root),
    path: root,
    name: basename(root),
    branch,
  }
}
export function registry(dir = join(homedir(), '.masa-ai-team')) {
  const file = join(dir, 'projects.json')
  async function paths() {
    try {
      const list = JSON.parse(await readFile(file, 'utf8'))
      if (!Array.isArray(list) || !list.every((v) => typeof v === 'string'))
        throw Error()
      return list
    } catch (e) {
      if (e.code === 'ENOENT') return []
      throw e
    }
  }
  async function save(list) {
    await mkdir(dir, { recursive: true, mode: 0o700 })
    const temp = join(dir, randomUUID() + '.tmp')
    await writeFile(temp, JSON.stringify(list), { mode: 0o600, flag: 'wx' })
    await rename(temp, file)
  }
  async function local() {
    return inspect(await realpath(process.cwd()), true)
  }
  return {
    async update({ action, path, key }) {
      let list = await paths()
      let selected
      if (action === 'add') {
        const project = await inspect(await canonical(path))
        selected = project.id
        if (!list.includes(project.path)) {
          if (list.length >= 32) throw Error()
          list.push(project.path)
          await save(list)
        }
      } else if (action === 'remove') {
        if (!list.some((p) => id(p) === key)) throw Error()
        list = list.filter((p) => id(p) !== key)
        await save(list)
      } else if (action !== 'list') throw Error()
      const others = await Promise.all(
        list.map(async (p) => {
          try {
            return await inspect(p)
          } catch {
            return { id: id(p), path: p, name: basename(p), branch: null }
          }
        }),
      )
      return { projects: [await local(), ...others], selected }
    },
    async target(key, branch) {
      const path =
        key === 'dashboard' ? null : (await paths()).find((p) => id(p) === key)
      const item = key === 'dashboard' ? await local() : await inspect(path)
      if (item.branch !== branch) throw Error()
      return item.path
    },
  }
}
