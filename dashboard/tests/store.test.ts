// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Task } from '../src/store'

async function loadStore() {
  vi.resetModules()
  return (await import('../src/store')).useTeam.getState
}

const draft: Task = {
  id: '',
  title: '動作確認',
  description: 'テスト用',
  status: '未着手',
  agent: '',
  project: '',
}

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

it('タスクの作成・割当変更・列移動・削除を履歴とともに保存する', async () => {
  const state = await loadStore()
  const initial = state()
  expect(initial.saveTask(draft)).toBe('')
  const created = state().tasks.find(
    (t) => !initial.tasks.some((old) => old.id === t.id),
  )
  expect(created?.id).toBeTruthy()
  expect(created).toMatchObject({ ...draft, id: expect.any(String) })
  expect(state().activities).not.toEqual(initial.activities)

  const id = created!.id
  for (const [status, agent] of [
    ['進行中', 'builder'],
    ['完了', 'quality'],
    ['未着手', ''],
  ] as const) {
    const previous = state().activities
    const updated = { ...draft, id, status, agent, description: status }
    expect(state().saveTask(updated)).toBe('')
    expect(state().tasks.filter((t) => t.id === id)).toEqual([updated])
    expect(state().activities).not.toEqual(previous)
  }
  const reload = await loadStore()
  expect(reload().tasks).toEqual(state().tasks)
  expect(reload().activities).toEqual(state().activities)
  expect(reload().deleteTask(id)).toBe('')
  expect(reload().tasks).toEqual(initial.tasks)
  expect(reload().activities).not.toEqual(state().activities)
  expect((await loadStore())().tasks).toEqual(initial.tasks)
})

it('案件の改名後も関連タスクを保護し、関連解除後に削除できる', async () => {
  const state = await loadStore()
  const initial = state().projects
  expect(state().saveProject({ id: '', name: '検証案件' })).toBe('')
  const project = state().projects.find((p) => p.name === '検証案件')!
  expect(project.id).toBeTruthy()
  expect(state().saveTask({ ...draft, project: project.id })).toBe('')
  const task = state().tasks.find((t) => t.project === project.id)!
  expect(state().saveProject({ ...project, name: '変更後' })).toBe('')
  expect(state().projects).toContainEqual({ id: project.id, name: '変更後' })
  const before = state()
  expect(state().deleteProject(project.id)).toMatch(/[ぁ-んァ-ン一-龠]/)
  expect(state().projects).toEqual(before.projects)
  expect(state().tasks).toContainEqual(task)
  expect(state().activities).toEqual(before.activities)
  expect(state().saveTask({ ...task, project: '' })).toBe('')
  expect(state().deleteProject(project.id)).toBe('')
  expect((await loadStore())().projects).toEqual(initial)
})

it('古いタブからの初期化を拒否し、別タブが保存した最新データを保持する', async () => {
  const stale = await loadStore()
  expect(stale().saveTask(draft)).toBe('')
  const current = await loadStore()
  expect(current().saveTask({ ...draft, title: '別タブで追加' })).toBe('')

  expect(stale().reset()).toMatch(/再読み込み/)
  const reload = await loadStore()
  expect(reload().tasks).toEqual(current().tasks)
  expect(reload().activities).toEqual(current().activities)
  expect(reload().projects).toEqual(current().projects)
})

it('保存に失敗したらタスクと履歴を保持し、再試行できる', async () => {
  const state = await loadStore()
  const before = state()
  const write = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(() => {
      throw new DOMException('容量不足', 'QuotaExceededError')
    })
  expect(state().saveTask(draft)).toMatch(/[ぁ-んァ-ン一-龠]/)
  expect(state().tasks).toEqual(before.tasks)
  expect(state().activities).toEqual(before.activities)
  write.mockRestore()
  expect(state().saveTask(draft)).toBe('')
  expect(state().tasks).toHaveLength(before.tasks.length + 1)
})

it.each(['{', '{"tasks":null}'])(
  '破損データ %s は明示的な初期化まで保護する',
  async (raw) => {
    const state = await loadStore()
    expect(state().saveTask(draft)).toBe('')
    const key = localStorage.key(0)!
    expect(key).toBeTruthy()
    localStorage.setItem(key, raw)
    const broken = await loadStore()
    expect(broken().loadError).toBeTruthy()
    expect(broken().saveTask(draft)).toMatch(/[ぁ-んァ-ン一-龠]/)
    expect(broken().saveProject({ id: '', name: '保護確認' })).toMatch(
      /[ぁ-んァ-ン一-龠]/,
    )
    expect(localStorage.getItem(key)).toBe(raw)
    expect(broken().reset()).toBe('')
    expect(broken().loadError).toBe('')
    expect(localStorage.getItem(key)).not.toBe(raw)
    expect((await loadStore())().loadError).toBe('')
  },
)

it('履歴500件の状態から1件追加すると最古の1件だけを除く', async () => {
  const state = await loadStore()
  expect(state().reset()).toBe('')
  const key = localStorage.key(0)!
  const data = JSON.parse(localStorage.getItem(key)!)
  data.activities = Array.from({ length: 500 }, (_, index) => ({
    id: String(index),
    message: '履歴' + index,
    time: 500 - index,
  }))
  localStorage.setItem(key, JSON.stringify(data))
  const full = await loadStore()
  expect(full().saveTask(draft)).toBe('')
  const saved = (await loadStore())().activities
  expect(saved).toHaveLength(500)
  expect(saved[0].message).toContain(draft.title)
  expect(saved.slice(1)).toEqual(data.activities.slice(0, 499))
})
