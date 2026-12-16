import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { agents } from './agents'
import { successor, type Result, type Member, type Entry } from './handoff'

export function HandoffPanel({
  result,
  prepare,
}: {
  result: Result
  prepare: (to: Member) => void
}) {
  const [to, setTo] = useState(successor(result.from))
  return (
    <div className="grid gap-3 border-t border-white/10 pt-4">
      <label htmlFor="recipient">次の担当者</label>
      <div className="flex flex-wrap gap-3">
        <select
          id="recipient"
          className="flex-1 min-w-40"
          value={to.id}
          onChange={(e) => setTo(agents.find((a) => a.id === e.target.value)!)}
        >
          {agents
            .filter((a) => a.id !== result.from.id)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.character} · {a.role}
              </option>
            ))}
        </select>
        <button className="secondary" onClick={() => prepare(to)}>
          引き継ぎ案を作成 <ArrowRight size={16} />
        </button>
      </div>
      <small>
        現在の依頼欄を下書きに置き換えます。長い内容は一部省略し、確認後に手動で送信します。
      </small>
    </div>
  )
}

export function History({
  entries,
  clear,
}: {
  entries: Entry[]
  clear: () => void
}) {
  const [filter, setFilter] = useState('')
  const visible = entries.filter((e) => !filter || e.agent === filter)
  return (
    <details className="panel p-5">
      <summary className="cursor-pointer">
        担当別の実行履歴（{entries.length}）
      </summary>
      <p className="muted my-3">
        このプロジェクト・ブランチの最新50件。依頼文・回答・差分は保存しません。
      </p>
      <div className="flex flex-wrap gap-3">
        <select
          aria-label="履歴の担当者"
          className="flex-1"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">全員</option>
          {agents.map((a) => (
            <option key={a.id}>{a.character}</option>
          ))}
        </select>
        <button
          className="secondary"
          disabled={!entries.length}
          onClick={() => {
            if (
              window.confirm('このブランチの全担当の実行履歴を削除しますか？')
            )
              clear()
          }}
        >
          履歴を消去
        </button>
      </div>
      <ol className="mt-3">
        {visible.map((e, i) => (
          <li className="py-2 border-t border-white/10" key={i}>
            <small>{new Date(e.at).toLocaleString('ja-JP')}</small>{' '}
            {e.from && e.from + ' → '}
            <strong>{e.agent}</strong> · {e.status}
          </li>
        ))}
      </ol>
      {!visible.length && <p>該当する履歴はありません。</p>}
    </details>
  )
}
