import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parse } from 'smol-toml'

// Resolve from the dashboard installation, never the selected project.
const folder = resolve('../.codex/agents')
const roles = new Set([
  'product',
  'architect',
  'ux',
  'builder',
  'quality',
  'reviewer',
])

export async function specialist(id) {
  if (!roles.has(id)) throw Error('Unknown agent')
  const config = parse(await readFile(resolve(folder, id + '.toml'), 'utf8'))
  const instructions = config.developer_instructions
  if (
    config.name !== id ||
    typeof instructions !== 'string' ||
    !instructions.trim()
  )
    throw Error('Invalid profile')
  return (
    '担当は ' +
    id +
    '。' +
    instructions +
    '\nライブでは編集・実行を伴う作業は提案に留め、ファイルを変更しないでください。'
  )
}
