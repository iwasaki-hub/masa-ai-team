import { create } from 'zustand'
import { z } from 'zod'
import { agents } from './agents'

export const statuses = ['未着手', '進行中', '完了'] as const
const nonBlank = z.string().trim().min(1)
const taskSchema = z
  .object({
    id: nonBlank,
    title: nonBlank,
    description: z.string(),
    status: z.enum(statuses),
    agent: z
      .string()
      .refine((id) => !id || agents.some((agent) => agent.id === id)),
    project: z.string(),
  })
  .strict()
const projectSchema = z.object({ id: nonBlank, name: nonBlank }).strict()
const activitySchema = z
  .object({
    id: nonBlank,
    time: z.number().int().min(0).max(8640000000000000),
    message: nonBlank,
  })
  .strict()

export type Task = z.infer<typeof taskSchema>
export type Project = z.infer<typeof projectSchema>
export type Activity = z.infer<typeof activitySchema>

function uniqueIds(items: { id: string }[]) {
  return new Set(items.map((item) => item.id)).size === items.length
}

const dataSchema = z
  .object({
    version: z.literal(1),
    projects: z.array(projectSchema).refine(uniqueIds),
    tasks: z.array(taskSchema).refine(uniqueIds),
    activities: z.array(activitySchema).refine(uniqueIds),
  })
  .strict()
  .refine(({ projects, tasks }) =>
    tasks.every(
      (task) =>
        !task.project ||
        projects.some((project) => project.id === task.project),
    ),
  )
type Data = z.infer<typeof dataSchema>
type Team = Data & {
  loadError: string
  saveTask: (task: Task) => string
  deleteTask: (id: string) => string
  saveProject: (project: Project) => string
  deleteProject: (id: string) => string
  reset: () => string
}

const storageKey = 'masa-team-v1'
const activityLimit = 500

function agentName(id: string) {
  return agents.find((agent) => agent.id === id)?.name ?? '未割当'
}

function initialData(): Data {
  const projects = [
    { id: 'site', name: 'コーポレートサイト刷新' },
    { id: 'shop', name: 'オンラインストア開発' },
    { id: 'portal', name: '会員ポータル構築' },
  ]
  const rows: [string, string, Task['status'], string, string][] = [
    [
      'site',
      'トップページの構成を決める',
      '進行中',
      'ux',
      'スマホでの情報の優先順位を確認する',
    ],
    [
      'shop',
      'カート機能を実装する',
      '進行中',
      'builder',
      '数量変更と合計金額の表示を連動させる',
    ],
    [
      'portal',
      '認証フローを設計する',
      '進行中',
      'architect',
      'ログインからセッション終了までの流れを図にする',
    ],
    [
      'shop',
      '購入フローを検証する',
      '進行中',
      'quality',
      '在庫切れ時の表示と復帰手順を確認する',
    ],
    [
      'site',
      '公開前のレビューを行う',
      '未着手',
      'reviewer',
      'リンクと公開設定を確認する',
    ],
    [
      'portal',
      '通知設定の要件をまとめる',
      '未着手',
      'product',
      '通知の種類と配信頻度を決める',
    ],
    [
      'shop',
      '商品検索を高速化する',
      '未着手',
      '',
      '検索時間を計測して改善箇所を特定する',
    ],
    [
      'site',
      'サイトマップを作成する',
      '完了',
      'product',
      '既存ページを整理して移行先を決める',
    ],
    [
      'shop',
      '商品一覧画面を設計する',
      '完了',
      'ux',
      '商品カードと絞り込みの配置を決める',
    ],
    [
      'portal',
      'データ構造を定義する',
      '完了',
      'architect',
      '会員情報の項目と制約を決める',
    ],
    [
      'site',
      '開発環境を構築する',
      '完了',
      'builder',
      'ローカルでの起動手順をまとめる',
    ],
    [
      'portal',
      '仕様書をレビューする',
      '完了',
      'reviewer',
      '閲覧権限の要件を確認する',
    ],
  ]
  const tasks = rows.map(
    ([project, title, status, agent, description], index) => ({
      id: 'task-' + index,
      project,
      title,
      status,
      agent,
      description,
    }),
  )
  const now = Date.now()
  const activities = tasks.slice(7).map((task, index) => ({
    id: 'activity-' + index,
    time: now - (index + 1) * 900000,
    message: `「${task.title}」を完了に変更しました`,
  }))
  return { version: 1, projects, tasks, activities }
}

function newId() {
  return crypto.getRandomValues(new Uint32Array(4)).join('-')
}

export const useTeam = create<Team>((set, get) => {
  let saved: string | null = null
  let data = initialData()
  let loadError = ''
  try {
    saved = localStorage.getItem(storageKey)
    if (saved !== null) {
      data = dataSchema.parse(JSON.parse(saved))
      data.activities = data.activities.slice(0, activityLimit)
    }
  } catch {
    loadError =
      '保存データを読み込めません。サンプルを表示しています。再読み込みか初期化を行ってください。'
  }

  function persist(next: Data) {
    const result = dataSchema.safeParse(next)
    if (!result.success)
      return '入力内容と担当者・プロジェクトの指定を確認してください。'
    try {
      if (localStorage.getItem(storageKey) !== saved) {
        return '保存データが変更されています。再読み込みしてください。'
      }
      const serialized = JSON.stringify(result.data)
      localStorage.setItem(storageKey, serialized)
      saved = serialized
    } catch {
      return '保存できませんでした。ブラウザの保存設定と空き容量を確認してください。'
    }
    set({ ...result.data, loadError: '' })
    return ''
  }

  function update(
    changes: Partial<Pick<Data, 'projects' | 'tasks'>>,
    message: string,
  ) {
    const { tasks, projects, activities, loadError } = get()
    if (loadError) return loadError
    return persist({
      version: 1,
      tasks,
      projects,
      ...changes,
      activities: [
        { id: newId(), time: Date.now(), message },
        ...activities.slice(0, activityLimit - 1),
      ],
    })
  }

  return {
    ...data,
    loadError,
    saveTask(task) {
      const { tasks } = get()
      const previous = tasks.find((item) => item.id === task.id)
      if (task.id && !previous) return '対象のタスクが見つかりません。'
      if (!task.title.trim()) return 'タスク名を入力してください。'
      const next = previous
        ? tasks.map((item) => (item.id === task.id ? task : item))
        : [...tasks, { ...task, id: newId() }]
      const action = !previous
        ? '追加'
        : previous.status === task.status
          ? '更新'
          : task.status + 'に変更'
      const assignment =
        previous && previous.agent !== task.agent
          ? `（担当 ${agentName(previous.agent)} → ${agentName(task.agent)}）`
          : ''
      return update(
        { tasks: next },
        `「${task.title.trim()}」を${action}しました${assignment}`,
      )
    },
    deleteTask(id) {
      const { tasks } = get()
      const task = tasks.find((item) => item.id === id)
      if (!task) return '対象のタスクが見つかりません。'
      return update(
        { tasks: tasks.filter((item) => item.id !== id) },
        `「${task.title}」を削除しました`,
      )
    },
    saveProject(project) {
      const { projects } = get()
      const name = project.name.trim()
      if (!name) return 'プロジェクト名を入力してください。'
      if (project.id && !projects.some((item) => item.id === project.id))
        return '対象のプロジェクトが見つかりません。'
      if (projects.some((item) => item.name === name && item.id !== project.id))
        return '同名のプロジェクトがあります。'
      const next = project.id
        ? projects.map((item) => (item.id === project.id ? project : item))
        : [...projects, { ...project, id: newId() }]
      return update(
        { projects: next },
        `プロジェクト「${name}」を${project.id ? '更新' : '追加'}しました`,
      )
    },
    deleteProject(id) {
      const { tasks, projects } = get()
      const project = projects.find((item) => item.id === id)
      if (!project) return '対象のプロジェクトが見つかりません。'
      if (tasks.some((task) => task.project === id))
        return '関連するタスクのプロジェクトを変更または解除してください。'
      return update(
        { projects: projects.filter((item) => item.id !== id) },
        `プロジェクト「${project.name}」を削除しました`,
      )
    },
    reset: () => persist(initialData()),
  }
})
