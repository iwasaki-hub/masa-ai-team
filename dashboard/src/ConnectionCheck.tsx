import { useState } from 'react'
import { usagePolicy, duration } from './usage'
import { Cable, Leaf } from 'lucide-react'
import { z } from 'zod'

const messages = {
  offline:
    '起動できません。ターミナルで codex --version と codex login status を確認してください。',
  failed: '応答を確認できません。Codex CLI のバージョンを確認してください。',
  timeout: '時間内に応答がありませんでした。',
  signedOut:
    '接続成功 · 未ログイン。ターミナルで codex login を実行し、ChatGPT を選んでください。',
  apiKey: 'APIキー認証を検出したため、利用枠を取得せず終了しました。',
  unsupported: 'ChatGPT 認証を確認できないため終了しました。',
  chatgpt: '接続成功 · ChatGPT 認証済み',
  busy: '別の接続確認が進行中です。',
  unavailable: '開発サーバーを http://127.0.0.1:5173/ で開いてください。',
}
const response = z.object({
  status: z.enum(
    Object.keys(messages) as [
      keyof typeof messages,
      ...(keyof typeof messages)[],
    ],
  ),
  windows: z
    .array(
      z.object({
        resetsAt: z.number().int().positive().lt(1e11).nullable().default(null),
        used: z.number().min(0).max(100),
        minutes: z.number().positive().nullable(),
      }),
    )
    .optional(),
})
type Result = z.infer<typeof response>
const key = 'masa:eco:v1'
const time = (ms: number) =>
  new Date(ms).toLocaleString('ja-JP', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  })
export function ConnectionCheck() {
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<Result>()
  const [eco, setEco] = useState(() => {
    try {
      return localStorage.getItem(key) !== 'off'
    } catch {
      return true
    }
  })
  const [saveError, setSaveError] = useState(false)
  const [checked, setChecked] = useState(0)
  function toggle() {
    try {
      localStorage.setItem(key, eco ? 'off' : 'on')
      setEco(!eco)
      setSaveError(false)
    } catch {
      setSaveError(true)
    }
  }
  const windows = result?.status === 'chatgpt' ? (result.windows ?? []) : []
  const policy = usagePolicy(windows, eco, checked)
  async function run() {
    setPending(true)
    setResult(undefined)
    try {
      const r = await fetch('/__masa/check', {
        method: 'POST',
        headers: { 'X-Masa-Check': '1' },
        signal: AbortSignal.timeout(20000),
      })
      setResult(
        r.ok
          ? response.parse(await r.json())
          : { status: r.status === 409 ? 'busy' : 'unavailable' },
      )
    } catch {
      setResult({ status: 'unavailable' })
    } finally {
      setChecked(Date.now())
      setPending(false)
    }
  }
  return (
    <section className="panel p-6 grid gap-4 justify-items-start mb-5">
      <h2 className="flex items-center gap-2">
        <Cable size={19} aria-hidden />
        Codex 利用枠
      </h2>
      <p>
        この PC の認証方式と利用枠を手動で確認します。AI
        への依頼やデモデータの変更はありません。
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3 w-full">
        <button className="secondary" disabled={pending} onClick={run}>
          {pending ? '確認中…' : result ? '利用枠を更新' : '接続を確認'}
        </button>
        {result && <small>確認日時 {time(checked)}</small>}
      </div>
      <div role="status" className="grid gap-3 w-full">
        {pending
          ? 'App Server に問い合わせています…'
          : result
            ? messages[result.status]
            : '未確認'}
        {result?.status === 'chatgpt' &&
          (windows.length ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {windows.map(({ used, minutes, resetsAt }, i) => {
                  const label = duration(minutes, i)
                  const color =
                    used >= 90 ? '#ff939d' : used >= 80 ? '#ffca78' : '#58d6b2'
                  return (
                    <div
                      key={i}
                      className="grid gap-3 rounded-xl border border-white/10 bg-white/[.025] p-4"
                    >
                      <div className="flex flex-wrap justify-between gap-2">
                        <strong>{label}</strong>
                        <span style={{ color }}>
                          残り {Number((100 - used).toFixed(2))}%
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={label + 'の使用率'}
                        aria-valuenow={used}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="h-2 rounded-full bg-white/10 overflow-hidden"
                      >
                        <div
                          className="h-full rounded-full"
                          style={{ backgroundColor: color, width: used + '%' }}
                        />
                      </div>
                      <small>
                        使用率 {used}% · リセット予定{' '}
                        {resetsAt ? time(resetsAt * 1000) : '未取得'}
                      </small>
                    </div>
                  )
                })}
              </div>
              <strong>
                {policy.label}
                {policy.maxAgents > 0
                  ? ' · 同時実行の目安 ' + policy.maxAgents + '名まで'
                  : ''}
              </strong>
            </>
          ) : (
            <p>利用枠は取得できませんでした。</p>
          ))}
      </div>
      <div className="w-full border-t border-white/10 pt-4 grid gap-3">
        <div className="flex justify-between items-center gap-2">
          <h3 className="flex items-center gap-2">
            <Leaf size={17} aria-hidden />
            Eco モード
          </h3>
          <button
            type="button"
            className="secondary"
            role="switch"
            aria-label="Eco モード"
            aria-checked={eco}
            onClick={toggle}
          >
            <span
              aria-hidden
              className={
                'rounded-full w-8 p-1 ' +
                (eco ? 'bg-emerald-500' : 'bg-zinc-600')
              }
            >
              <span
                className={
                  'block size-3 rounded-full bg-white ' + (eco ? 'ml-auto' : '')
                }
              />
            </span>
            {eco ? 'ON' : 'OFF'}
          </button>
        </div>
        {saveError && <p role="alert">設定を保存できませんでした。</p>}
        <p>
          通常時は{eco ? '1名' : '最大2名'}
          。いずれかの使用率が80%以上で1名、90%以上で新規実行を保留する設定です。
        </p>
        <small>
          手動確認時点の判定です。ライブ実行は常に1件までです。外部の Codex
          やデモの稼働表示には影響しません。
        </small>
      </div>
    </section>
  )
}
