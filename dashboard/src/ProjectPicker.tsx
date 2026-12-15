import { useState, useEffect } from 'react'
import { FolderGit2, RefreshCw } from 'lucide-react'

export type Target = {
  id: string
  name: string
  path: string
  branch: string | null
}

export function ProjectPicker({
  running,
  onSelect,
}: {
  running: boolean
  onSelect: (p: Target | undefined) => void
}) {
  const [items, setItems] = useState<Target[]>([])
  const [id, setId] = useState('dashboard')
  const [path, setPath] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const item = items.find((p) => p.id === id)
  async function update(action: string, signal?: AbortSignal) {
    setBusy(true)
    setError('')
    onSelect(undefined)
    try {
      const res = await fetch('/__masa/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Masa-Check': '1',
          'X-Masa-Confirm': 'projects',
        },
        body: JSON.stringify({
          action,
          path: path.trim().replace(/^"(.*)"$/, '$1'),
          key: id,
        }),
        signal,
      })
      if (!res.ok) throw Error()
      const { projects, selected }: { projects: Target[]; selected?: string } =
        await res.json()
      if (signal?.aborted) return
      setItems(projects)
      const next = selected ?? (action === 'remove' ? 'dashboard' : id)
      setId(next)
      onSelect(projects.find((p) => p.id === next))
      if (action === 'add') setPath('')
    } catch {
      if (!signal?.aborted)
        setError(
          action === 'add'
            ? '登録できません。通常の .git フォルダーを含むリポジトリの絶対パスを確認してください。'
            : '一覧を取得できません。開発サーバーの状態を確認して再読込してください。',
        )
    } finally {
      if (!signal?.aborted) setBusy(false)
    }
  }
  useEffect(() => {
    const c = new AbortController()
    void update('list', c.signal)
    return () => c.abort()
  }, [])
  return (
    <fieldset disabled={running || busy} className="panel grid gap-3 p-5">
      <label htmlFor="target" className="flex gap-2 items-center font-bold">
        <FolderGit2 size={18} />
        対象プロジェクト
      </label>
      <div className="flex gap-2">
        <select
          className="flex-1"
          id="target"
          value={id}
          onChange={(e) => {
            setId(e.target.value)
            setError('')
            onSelect(items.find((p) => p.id === e.target.value))
          }}
        >
          {items.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.branch ?? '利用不可'}
            </option>
          ))}
        </select>
        <button
          className="secondary"
          onClick={() => update('list')}
          aria-label="対象を再読込"
        >
          <RefreshCw size={16} />
        </button>
      </div>
      {item && (
        <>
          <div className="break-all text-sm">{item.path}</div>
          <div className="flex flex-wrap justify-between items-center gap-2">
            <strong className="break-all">
              {item.branch
                ? 'Git · ' + item.branch
                : '利用不可 · フォルダーを確認してください'}
            </strong>
            {id !== 'dashboard' && (
              <button
                className="secondary"
                onClick={() => {
                  if (
                    window.confirm(
                      item.name +
                        ' の登録を解除しますか？ ファイルは削除されません。',
                    )
                  )
                    void update('remove')
                }}
              >
                登録解除
              </button>
            )}
          </div>
        </>
      )}
      <details>
        <summary className="cursor-pointer">ローカルフォルダーを登録</summary>
        <div className="grid gap-3 mt-3">
          <small>
            信頼できる Git リポジトリの絶対パスを入力してください。登録先はこの
            PC に保存します。
          </small>
          <input
            aria-label="フォルダーの絶対パス"
            placeholder="C:\Projects\dine-story"
            value={path}
            onChange={(e) => setPath(e.target.value)}
          />
          <button
            className="secondary justify-self-start"
            disabled={!path.trim()}
            onClick={() => update('add')}
          >
            登録して選択
          </button>
        </div>
      </details>
      {busy && <small>確認中…</small>}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  )
}
