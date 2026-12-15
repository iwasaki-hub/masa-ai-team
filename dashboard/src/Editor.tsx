import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Trash2, X } from 'lucide-react'
import { agents } from './agents'
import { statuses, useTeam, type Task, type Project } from './store'

type Item = Task | Project
export type Selection = Item | 'reset' | (typeof agents)[number]

export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby="modal-title" onCancel={close}>
      <div className="flex items-center justify-between mb-5">
        <h2 id="modal-title">{title}</h2>
        <button aria-label="閉じる" onClick={close}>
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function Editor({
  item,
  close,
}: {
  item: Item | 'reset'
  close: () => void
}) {
  const team = useTeam()
  const [draft, set] = useState(item)
  const [error, report] = useState('')
  const [deleting, confirm] = useState(false)
  const savedName =
    item === 'reset' ? '' : 'title' in item ? item.title : item.name
  const isReset = draft === 'reset'
  const task = !isReset && 'title' in draft
  const title = isReset
    ? 'デモデータを初期化'
    : (task ? 'タスク' : 'プロジェクト') +
      'を' +
      (deleting ? '削除' : draft.id ? '編集' : '追加')
  function submit() {
    let result: string
    if (isReset) result = team.reset()
    else if (deleting)
      result = task ? team.deleteTask(draft.id) : team.deleteProject(draft.id)
    else result = task ? team.saveTask(draft) : team.saveProject(draft)
    if (result) report(result)
    else close()
  }
  return (
    <Dialog title={title} close={close}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {isReset ? (
          <p>
            このブラウザのタスク、プロジェクト、作業履歴を初期サンプルに戻します。変更は失われます。
          </p>
        ) : deleting ? (
          <p>「{savedName}」を削除しますか？ この操作は取り消せません。</p>
        ) : task ? (
          <>
            <label>
              タスク名
              <input
                required
                maxLength={100}
                value={draft.title}
                onChange={(e) => set({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              説明
              <textarea
                rows={3}
                maxLength={1000}
                value={draft.description}
                onChange={(e) => set({ ...draft, description: e.target.value })}
              />
            </label>
            <label>
              担当エージェント
              <select
                value={draft.agent}
                onChange={(e) => set({ ...draft, agent: e.target.value })}
              >
                <option value="">未割当</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.character} · {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              プロジェクト
              <select
                value={draft.project}
                onChange={(e) => set({ ...draft, project: e.target.value })}
              >
                <option value="">未設定</option>
                {team.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              ステータス
              <select
                value={draft.status}
                onChange={(e) =>
                  set({ ...draft, status: e.target.value as Task['status'] })
                }
              >
                {statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <label>
            プロジェクト名
            <input
              required
              maxLength={60}
              value={draft.name}
              onChange={(e) => set({ ...draft, name: e.target.value })}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="flex items-center gap-2 mt-2 flex-wrap">
          {!isReset && !deleting && draft.id && (
            <button
              className="danger mr-auto"
              type="button"
              onClick={() => {
                report('')
                confirm(true)
              }}
            >
              <Trash2 size={15} />
              削除
            </button>
          )}
          <button
            type="button"
            className="secondary ml-auto"
            onClick={() => {
              if (deleting) {
                confirm(false)
                report('')
              } else close()
            }}
          >
            キャンセル
          </button>
          <button className={deleting || isReset ? 'destructive' : 'primary'}>
            {isReset ? '初期化する' : deleting ? '削除する' : '保存'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
