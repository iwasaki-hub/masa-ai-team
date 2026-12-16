import { useState } from 'react'
import type { Target } from './ProjectPicker'
export type Proposal = { file: string; token: string; diff: string }
type Entry = { file: string; branch: string; at: string }
function read(key: string): Entry[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(data)
      ? data.filter(
          (e) =>
            typeof e?.file === 'string' &&
            typeof e.branch === 'string' &&
            typeof e.at === 'string',
        )
      : []
  } catch {
    return []
  }
}
export function Review({
  target,
  proposal,
  clear,
  lock,
  applied,
}: {
  target: Target
  proposal?: Proposal
  clear: () => void
  applied: (proposal: Proposal) => void
  lock: (value: boolean) => void
}) {
  const key = 'masa:changes:' + target.id
  const [entries, setEntries] = useState(() => read(key))
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  async function decide(action: 'approve' | 'reject') {
    if (!proposal || busy) return
    if (
      action === 'approve' &&
      !window.confirm(
        target.path +
          '\n' +
          target.branch +
          '\n' +
          proposal.file +
          '\nこの差分をディスクに書き込みますか？',
      )
    )
      return
    setBusy(true)
    lock(true)
    try {
      const response = await fetch('/__masa/decision', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Masa-Check': '1',
          'X-Masa-Confirm': 'decision',
        },
        body: JSON.stringify({
          token: proposal.token,
          projectId: target.id,
          branch: target.branch,
          action,
        }),
      })
      if (!response.ok) {
        setNotice(
          '適用できません。期限・ブランチ・ファイルの変更を確認し、再提案してください。',
        )
        return
      }
      const result = await response.json()
      if (!result.applied) {
        setNotice('変更案を破棄しました。')
        return
      }
      applied(proposal)
      const list = [
        { file: result.file, at: result.at, branch: target.branch ?? '' },
        ...read(key),
      ].slice(0, 50)
      setEntries(list)
      setNotice('変更を適用しました。Git の差分を確認してください。')
      try {
        localStorage.setItem(key, JSON.stringify(list))
      } catch {
        setNotice('適用済みですが履歴は保存できませんでした。')
      }
    } catch {
      setNotice('結果を確認できません。再送前に Git の差分を確認してください。')
    } finally {
      clear()
      lock(false)
      setBusy(false)
    }
  }
  return (
    <section className="panel grid gap-3 p-5">
      {proposal ? (
        <>
          <h2>変更案 · 承認待ち</h2>
          <p className="break-all">
            {target.path} / {proposal.file} · {target.branch}
          </p>
          <pre className="overflow-auto max-h-96 bg-black/40 text-sm rounded-lg p-3">
            {proposal.diff.split('\n').map((line, i) => (
              <span
                key={i}
                className={
                  line.startsWith('+')
                    ? 'text-emerald-300'
                    : line.startsWith('-')
                      ? 'text-red-300'
                      : ''
                }
              >
                {line + '\n'}
              </span>
            ))}
          </pre>
          <small>
            有効期限は10分です。承認後、作業ファイルに反映します。コミットは行いません。
          </small>
          <div className="flex flex-wrap gap-3">
            <button
              disabled={busy}
              className="secondary"
              onClick={() => decide('reject')}
            >
              却下
            </button>
            <button
              disabled={busy}
              className="primary"
              onClick={() => decide('approve')}
            >
              承認して適用
            </button>
          </div>
        </>
      ) : (
        <p role="status">{notice}</p>
      )}
      <details>
        <summary className="cursor-pointer">
          このブラウザの変更履歴（{entries.length}）
        </summary>
        {entries.map((e, i) => (
          <p className="break-all" key={i}>
            {new Date(e.at).toLocaleString()} · {e.branch} · {e.file}
          </p>
        ))}
      </details>
    </section>
  )
}
