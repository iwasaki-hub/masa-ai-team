import { TeamPlan } from './TeamPlan'
import { HandoffPanel, History } from './HandoffPanel'
import {
  draft,
  historyKey,
  readHistory,
  type Result,
  type Entry,
} from './handoff'
import { Review, type Proposal } from './Review'
import { agents } from './agents'
import { AgentIcon } from './AgentIcon'
import Markdown from 'react-markdown'
import { ProjectPicker, type Target } from './ProjectPicker'
import { useEffect, useRef, useState } from 'react'
import { Send, Square } from 'lucide-react'

const labels: Record<string, string> = {
  duplicate: '同じ文章がすでに末尾にあります。',
  mismatch:
    '原文を一意に特定できません。末尾への追加には「末尾に追記」を選択してください。',
  unchanged: '変更前後が同じです。',
  invalidProposal:
    '変更案の形式または内容を検証できません。末尾への追加には「末尾に追記」を選択してください。',

  completed: '完了',
  limited: '使用率90%以上のため送信を保留しました。',
  unknown: '利用枠が不明なため送信を保留しました。',
  apiKey: 'API キー認証のため送信できません。',
  signedOut: 'Codex CLI で ChatGPT にログインしてください。',
  unsupported: 'ChatGPT 認証が必要です。',
  offline: 'Codex CLI の起動または接続に失敗しました。',
  timeout: '制限時間に達したため停止を要求しました。',
  failed: '処理に失敗しました。設定で接続状態を確認してください。',
}
export function Live() {
  const [result, remember] = useState<Result>()
  const [source, setSource] = useState('')
  const [entries, setEntries] = useState<Entry[]>([])
  const [warning, warn] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const [proposal, setProposal] = useState<Proposal>()
  const [mode, setMode] = useState('read')
  const editing = mode !== 'read'
  const literal = mode === 'append'
  const [addition, setAddition] = useState('')
  const [file, setFile] = useState('')
  const [applying, lock] = useState(false)
  const [agent, choose] = useState(agents[0])
  const [target, select] = useState<Target>()
  const [prompt, edit] = useState('')
  const [answer, show] = useState('')
  const [logs, log] = useState<string[]>([])
  const [running, setRunning] = useState(false)
  const [team, setTeam] = useState(false)
  const [working, setWorking] = useState(false)
  const blocked = working || running || applying || !!proposal
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const key = historyKey(target?.id ?? '', target?.branch ?? '')
  function save(list: Entry[]) {
    setEntries(list)
    try {
      localStorage.setItem(key, JSON.stringify(list))
      warn(false)
    } catch {
      warn(true)
    }
  }
  function record(
    status: string,
    member = agent,
    from = literal ? '' : source,
  ) {
    save(
      [
        {
          at: Date.now(),
          agent: member.character,
          from,
          status,
        },
        ...readHistory(key),
      ].slice(0, 50),
    )
  }
  const request = literal
    ? '末尾に追記'
    : prompt.split('\n以下は参考資料です。')[0].trim()
  async function run() {
    if (
      blocked ||
      (editing && !file.trim()) ||
      controller.current ||
      !target?.branch ||
      !(literal ? addition : prompt).trim() ||
      (!literal &&
        !window.confirm(
          agent.character +
            ' · ' +
            agent.role +
            '\n' +
            target.path +
            '\n' +
            target.branch +
            (editing ? '\n変更案のみ · ' + file.trim() : '') +
            '\nChatGPT の利用枠を消費します。入力した内容を Codex に送信しますか？',
        ))
    )
      return
    remember(undefined)
    let output = ''
    let outcome = '通信エラー'
    const c = new AbortController()
    controller.current = c
    setRunning(true)
    show('')
    log(['接続中'])
    try {
      const response = await fetch('/__masa/run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Masa-Check': '1',
          'X-Masa-Confirm': 'run',
        },
        body: JSON.stringify({
          literal,
          prompt: literal ? addition : prompt,
          file: editing ? file.trim() : undefined,
          agentId: agent.id,
          projectId: target.id,
          branch: target.branch,
        }),
        signal: c.signal,
      })
      if (!response.ok || !response.body) {
        outcome = '受付失敗'
        log([
          response.status === 415
            ? '対象外です。既存のUTF-8ソースファイルの相対パスを確認してください。'
            : response.status === 400
              ? '担当設定または入力を確認してください。'
              : response.status === 422
                ? '対象フォルダーまたはブランチが変わりました。対象を再読込してください。'
                : response.status === 409
                  ? 'ほかの処理が実行中です。'
                  : '開発サーバーの接続先を確認してください。',
        ])
        return
      }
      const reader = response.body
        .pipeThrough(new TextDecoderStream())
        .getReader()
      let buffer = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) throw Error()
        buffer += value
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          const item = JSON.parse(line)
          if (item.event === 'proposal') setProposal(item)
          if (item.event === 'delta') {
            output += item.text
            show(output)
          }
          if (item.event === 'progress')
            log((old) => [...old.slice(-7), item.text])
          if (item.event === 'end') {
            outcome =
              item.status === 'completed' && editing
                ? literal
                  ? '追記案（AI通信なし）'
                  : '変更案作成'
                : (labels[item.status] ?? labels.failed)
            if (item.status === 'completed' && !editing && output.trim())
              remember({ from: agent, request, content: output.trim() })
            log((old) => [...old, labels[item.status] ?? labels.failed])
            return
          }
        }
      }
    } catch {
      log((old) => [
        ...old,
        c.signal.aborted
          ? '停止を要求し、受信を終了しました。'
          : '接続が切れました。',
      ])
    } finally {
      record(c.signal.aborted ? '停止要求' : outcome)
      controller.current = null
      setRunning(false)
    }
  }
  return (
    <section className="grid gap-5">
      <ProjectPicker
        running={blocked}
        onSelect={(p) => {
          setMode('read')
          setAddition('')
          setFile('')
          edit('')
          setSource('')
          remember(undefined)
          warn(false)
          setEntries(p?.branch ? readHistory(historyKey(p.id, p.branch)) : [])
          select(p)
          show('')
          log([])
        }}
      />
      <button
        className="secondary"
        disabled={blocked || !target?.branch}
        onClick={() => setTeam(!team)}
      >
        {team ? '個別依頼に戻る' : 'NAVI チーム計画'}
      </button>
      {team ? (
        target?.branch && (
          <TeamPlan
            key={key}
            target={target}
            lock={setWorking}
            labels={labels}
            record={record}
          />
        )
      ) : (
        <>
          <fieldset
            className="panel p-5 grid gap-3"
            disabled={blocked}
            aria-label="担当エージェント"
          >
            <h2>担当エージェント</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2">
              {agents.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={agent.id === a.id}
                  className="specialist"
                  style={{
                    borderColor: agent.id === a.id ? a.color : undefined,
                  }}
                  onClick={() => {
                    if (agent.id !== a.id) {
                      setMode('read')
                      setAddition('')
                      setFile('')
                      if (source) edit('')
                      remember(undefined)
                      setSource('')
                      choose(a)
                      show('')
                      log([])
                    }
                  }}
                >
                  <AgentIcon agent={a} />
                  <strong style={{ color: a.color }}>{a.character}</strong>
                  <small>{a.name}</small>
                </button>
              ))}
            </div>
            <p>
              {agent.role} ·{' '}
              {agent.id === 'builder'
                ? 'コード分析・実装方針の提案'
                : agent.id === 'quality'
                  ? 'テスト設計・品質確認の提案'
                  : agent.job}
            </p>
          </fieldset>
          <div className="panel p-5 grid gap-3">
            {agent.id === 'builder' && (
              <fieldset disabled={blocked} className="grid gap-2">
                <label htmlFor="mode">実行モード</label>
                <select
                  id="mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                >
                  <option value="read">読み取り専用</option>
                  <option value="append">末尾に追記 · AI通信なし</option>
                  <option value="edit">編集 · 承認後に適用</option>
                </select>
                {editing && (
                  <>
                    <label htmlFor="file">
                      対象ファイル（プロジェクトからの相対パス）
                    </label>
                    <input
                      id="file"
                      placeholder="src/App.tsx"
                      value={file}
                      onChange={(e) => setFile(e.target.value)}
                    />
                    <small>
                      既存の TS / JS / CSS / Markdown / Vue / Svelte
                      1ファイル、1箇所。未保存の作業を先に保存してください。
                    </small>
                  </>
                )}
              </fieldset>
            )}
            <label className="font-bold" htmlFor="instruction">
              {literal ? '追記する本文' : 'Codex への依頼'}
            </label>
            <p className="muted">
              {literal
                ? '文章だけを入力してください。改行を補い、承認後に追記します。'
                : '選択したフォルダーから読み取り専用で毎回新しい会話を開始します。秘密情報を入力しないでください。'}
            </p>
            {source && !literal && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <strong>
                  {source} → {agent.character} · 引き継ぎ資料を含む依頼
                </strong>
                <button
                  className="secondary"
                  disabled={blocked}
                  onClick={() => {
                    edit('')
                    setSource('')
                  }}
                >
                  下書きをクリア
                </button>
                <small>
                  {prompt.length} / 2000文字 ·
                  不要な情報を削除してから送信してください。
                </small>
              </div>
            )}
            <textarea
              ref={input}
              id="instruction"
              rows={4}
              maxLength={2000}
              disabled={blocked}
              value={literal ? addition : prompt}
              onChange={(e) => (literal ? setAddition : edit)(e.target.value)}
              placeholder={
                literal
                  ? 'Masa AI Teamによる動作検証'
                  : '例　このダッシュボードの機能を3行で説明して'
              }
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <small>
                {literal
                  ? 'ローカル処理'
                  : '同時1件 · 最長2分 · 使用率90%以上で保留'}
              </small>
              {running ? (
                <button
                  className="secondary danger"
                  onClick={() => controller.current?.abort()}
                >
                  <Square size={15} />
                  停止
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={
                    blocked ||
                    (editing && !file.trim()) ||
                    !(literal ? addition : prompt).trim() ||
                    !target?.branch
                  }
                  onClick={run}
                >
                  <Send size={16} />
                  {editing ? '変更案を作成' : '送信する'}
                </button>
              )}
            </div>
            <small>
              {literal
                ? 'AI利用枠を消費しません。'
                : '送信すると利用枠を消費します。'}
              画面を移動すると停止を要求し、表示内容を消去します。
            </small>
          </div>
          <div className="panel p-5 grid gap-3">
            <h2>実行ログ</h2>
            <ol className="muted" role="log">
              {logs.length ? (
                logs.map((line, i) => <li key={i}>{line}</li>)
              ) : (
                <li>送信待ち</li>
              )}
            </ol>
            {target && agent.id === 'builder' && (
              <Review
                key={target.id}
                target={target}
                proposal={proposal}
                clear={() => setProposal(undefined)}
                lock={lock}
                applied={(p) => {
                  record('変更適用')
                  remember({
                    from: agent,
                    request,
                    content:
                      '適用済みファイル：' +
                      p.file +
                      '。現在のファイルと Git 差分を確認してください。',
                  })
                }}
              />
            )}
            <h2>{agent.character} の回答</h2>
            <div className="live-answer" aria-busy={running}>
              {answer ? (
                <Markdown
                  skipHtml
                  components={{
                    img: () => null,
                    a: ({ children }) => <span>{children}</span>,
                    h1: ({ children }) => <h3>{children}</h3>,
                    h2: ({ children }) => <h3>{children}</h3>,
                  }}
                >
                  {answer}
                </Markdown>
              ) : editing ? (
                '編集モードでは変更案を差分で表示します。'
              ) : (
                '回答はここに表示されます。'
              )}
            </div>
            {result && !blocked && (
              <HandoffPanel
                result={result}
                prepare={(to) => {
                  setMode('read')
                  setFile('')
                  setAddition('')
                  choose(to)
                  setSource(result.from.character)
                  edit(draft(result, to))
                  remember(undefined)
                  show('')
                  log([])
                  requestAnimationFrame(() => {
                    input.current?.focus()
                    input.current?.scrollIntoView({ block: 'center' })
                  })
                }}
              />
            )}
          </div>
        </>
      )}
      {target?.branch && (
        <History key={key} entries={entries} clear={() => save([])} />
      )}
      {warning && <p role="alert">実行履歴を保存できませんでした。</p>}
    </section>
  )
}
