import { useState } from 'react'
import { Cable } from 'lucide-react'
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
        used: z.number().min(0).max(100),
        minutes: z.number().positive().nullable(),
      }),
    )
    .optional(),
})
type Result = z.infer<typeof response>
export function ConnectionCheck() {
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<Result>()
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
      setPending(false)
    }
  }
  return (
    <section className="panel p-6 grid gap-4 justify-items-start mb-5">
      <h2 className="flex items-center gap-2">
        <Cable size={19} aria-hidden />
        Codex 接続確認
      </h2>
      <p>
        この PC の認証方式と利用枠を手動で確認します。AI
        への依頼やデモデータの変更はありません。
      </p>
      <button className="secondary" disabled={pending} onClick={run}>
        {pending ? '確認中…' : '接続を確認'}
      </button>
      <div role="status" className="grid gap-2">
        {pending
          ? 'App Server に問い合わせています…'
          : result
            ? messages[result.status]
            : '未確認'}
        {result?.status === 'chatgpt' &&
          (result.windows?.length ? (
            result.windows.map(({ minutes, used }, i) => (
              <p key={i}>
                {minutes
                  ? minutes % 1440 === 0
                    ? minutes / 1440 + '日'
                    : minutes % 60 === 0
                      ? minutes / 60 + '時間'
                      : minutes + '分'
                  : '利用枠 ' + (i + 1)}
                の利用率 {used}%
              </p>
            ))
          ) : (
            <p>利用枠は取得できませんでした。</p>
          ))}
      </div>
      <small>
        確認時点の結果です。確認後に切断し、エージェントの表示はデモのままです。
      </small>
    </section>
  )
}
