import { useEffect, useRef, useState } from 'react'
import { manager, planning, parsePlan, assignment } from './plan'
import type { Target } from './ProjectPicker'
import type { Member } from './handoff'
import { AgentIcon } from './AgentIcon'

export function TeamPlan({
  target,
  lock,
  record,
  labels,
}: {
  target: Target
  lock: (v: boolean) => void
  record: (status: string, member: Member, from: string) => void
  labels: Record<string, string>
}) {
  const [goal, setGoal] = useState('')
  const [steps, setSteps] = useState<ReturnType<typeof parsePlan>>([])
  const [answers, setAnswers] = useState<string[]>([])
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [started, start] = useState(false)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  async function execute() {
    const plan = steps.length === 0
    if (
      active.current ||
      started ||
      !goal.trim() ||
      !target.branch ||
      !window.confirm(
        target.path +
          '\n' +
          target.branch +
          '\n' +
          (plan
            ? 'NAVI に計画作成を依頼します（1回）。'
            : '承認した順に最大' +
              steps.length +
              '回送信します。直前の回答の先頭最大1000文字も次の担当に送ります。') +
          '\nChatGPT の利用枠を消費します。続けますか？',
      )
    )
      return
    const c = new AbortController()
    active.current = c
    lock(true)
    setBusy(true)
    if (!plan) start(true)
    let last = '',
      from = plan ? '' : manager.character
    try {
      for (const { member, task } of plan
        ? [{ member: manager, task: '' }]
        : steps) {
        c.signal.throwIfAborted()
        const prefix = member.character + ' · '
        setStatus(prefix + '接続中')
        let outcome = '通信エラー'
        try {
          const response = await fetch('/__masa/run', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Masa-Check': '1',
              'X-Masa-Confirm': 'run',
            },
            signal: c.signal,
            body: JSON.stringify({
              projectId: target.id,
              branch: target.branch,
              agentId: member.id,
              finalOnly: true,
              prompt: plan ? planning(goal) : assignment(goal, task, last),
            }),
          })
          if (!response.ok || !response.body) {
            outcome =
              '受付失敗（' +
              response.status +
              '）対象とブランチを再確認してください。'
            throw Error()
          }
          const reader = response.body
            .pipeThrough(new TextDecoderStream())
            .getReader()
          let buffer = '',
            output = '',
            complete = false
          while (!complete) {
            const { done, value } = await reader.read()
            if (done) throw Error()
            buffer += value
            const lines = buffer.split('\n')
            buffer = lines.pop() ?? ''
            for (const line of lines) {
              const item = JSON.parse(line)
              if (item.event === 'progress') setStatus(prefix + item.text)
              if (item.event === 'delta') output += item.text
              if (item.event === 'end') {
                if (item.status !== 'completed') {
                  outcome = labels[item.status] ?? labels.failed
                  throw Error()
                }
                complete = true
                break
              }
            }
          }
          c.signal.throwIfAborted()
          outcome = '回答が空のため停止しました。'
          if (!output.trim()) throw Error()
          if (plan) {
            outcome = '計画を検証できません。依頼を絞って再作成してください。'
            setSteps(parsePlan(output))
            outcome = '計画作成'
          } else {
            last = output.trim()
            setAnswers((old) => [...old, last])
            outcome = '完了'
          }
        } catch {
          if (c.signal.aborted) outcome = '停止要求'
          setStatus(prefix + outcome)
          return
        } finally {
          record(outcome, member, from)
        }
        from = member.character
      }
      setStatus(
        plan
          ? '計画を確認してください。承認まで送信はありません。'
          : '全工程が完了しました。',
      )
    } finally {
      active.current = null
      lock(false)
      setBusy(false)
    }
  }
  return (
    <section className="panel grid gap-3 p-5">
      <h2>NAVI にチーム計画を依頼</h2>
      <p className="muted">
        読み取り専用 ·
        計画1回＋承認後に最大2名を順次実行。各回の使用率90%以上・不明時は停止。自動再試行なし。
      </p>
      <label htmlFor="team-goal">チームの目標</label>
      <textarea
        id="team-goal"
        rows={3}
        maxLength={600}
        value={goal}
        disabled={busy || !!steps.length}
        placeholder="例　検索結果が0件のときの改善案とテスト観点を整理して"
        onChange={(e) => setGoal(e.target.value)}
      />
      <small>
        秘密情報は入力しないでください。次の担当には直前の回答の先頭最大1000文字を共有します。
      </small>
      {steps.map(({ member, task }, i) => (
        <article
          key={member.id}
          className="grid gap-2 border-t border-white/10 pt-3"
        >
          <div className="flex gap-2 items-center">
            <AgentIcon agent={member} />
            <strong style={{ color: member.color }}>
              {i + 1}. {member.character}
            </strong>{' '}
            {member.role}
          </div>
          <p className="break-all">{task}</p>
          {answers[i] && (
            <div className="live-answer whitespace-pre-wrap">{answers[i]}</div>
          )}
        </article>
      ))}
      <p role="status">{status}</p>
      <div className="flex flex-wrap gap-3">
        {busy ? (
          <button
            className="secondary danger"
            onClick={() => active.current?.abort()}
          >
            チームを停止
          </button>
        ) : (
          <>
            {!started && (
              <button
                className="primary"
                disabled={!goal.trim()}
                onClick={execute}
              >
                {steps.length ? '計画を承認して実行' : '計画を作成'}
              </button>
            )}
            {!!steps.length && (
              <button
                className="secondary"
                onClick={() => {
                  setSteps([])
                  setAnswers([])
                  start(false)
                  setStatus('')
                }}
              >
                {started ? '新しい計画へ' : '計画を破棄'}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  )
}
