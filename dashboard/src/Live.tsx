import { ProjectPicker, type Target } from './ProjectPicker'
import { useEffect, useRef, useState } from 'react'
import { Send, Square } from 'lucide-react'

const labels: Record<string, string> = {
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
  const [target, select] = useState<Target>()
  const [prompt, edit] = useState('')
  const [answer, show] = useState('')
  const [logs, log] = useState<string[]>([])
  const [running, setRunning] = useState(false)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  async function run() {
    if (
      controller.current ||
      !target?.branch ||
      !prompt.trim() ||
      !window.confirm(
        target.path +
          '\n' +
          target.branch +
          '\nChatGPT の利用枠を消費します。入力した内容を Codex に送信しますか？',
      )
    )
      return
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
          prompt,
          projectId: target.id,
          branch: target.branch,
        }),
        signal: c.signal,
      })
      if (!response.ok || !response.body) {
        log([
          response.status === 422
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
          if (item.event === 'delta') show((old) => old + item.text)
          if (item.event === 'progress')
            log((old) => [...old.slice(-7), item.text])
          if (item.event === 'end') {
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
      controller.current = null
      setRunning(false)
    }
  }
  return (
    <section className="grid gap-5">
      <ProjectPicker
        running={running}
        onSelect={(p) => {
          select(p)
          show('')
          log([])
        }}
      />
      <div className="panel p-5 grid gap-3">
        <label className="font-bold" htmlFor="instruction">
          Codex への依頼
        </label>
        <p className="muted">
          選択したフォルダーから読み取り専用で毎回新しい会話を開始します。秘密情報を入力しないでください。
        </p>
        <textarea
          id="instruction"
          rows={4}
          maxLength={2000}
          disabled={running}
          value={prompt}
          onChange={(e) => edit(e.target.value)}
          placeholder="例　このダッシュボードの機能を3行で説明して"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <small>同時1件 · 最長2分 · 使用率90%以上で保留</small>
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
              disabled={!prompt.trim() || !target?.branch}
              onClick={run}
            >
              <Send size={16} />
              送信する
            </button>
          )}
        </div>
        <small>
          送信すると利用枠を消費します。画面を移動すると停止を要求し、表示内容を消去します。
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
        <h2>回答</h2>
        <div
          className="whitespace-pre-wrap [overflow-wrap:anywhere]"
          aria-busy={running}
        >
          {answer || '回答はここに表示されます。'}
        </div>
      </div>
    </section>
  )
}
