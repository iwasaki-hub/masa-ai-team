import { approvals, prepare } from './edits.mjs'
import { specialist } from './specialist.mjs'
import { registry } from './projects.mjs'
import { probe } from './probe.mjs'
export function connectionCheck(
  check = probe,
  execute = probe,
  projects = registry(),
) {
  const edits = approvals(projects)
  let busy = false
  return {
    name: 'masa-local-check',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const decision = req.url === '/__masa/decision'
        const registration = req.url === '/__masa/projects'
        const live = req.url === '/__masa/run'
        res.setHeader('X-Frame-Options', 'DENY')
        if (!decision && !registration && !live && req.url !== '/__masa/check')
          return next()
        res.setHeader('Cache-Control', 'no-store')
        const host = '127.0.0.1:5173'
        if (
          req.socket.localAddress !== '127.0.0.1' ||
          req.socket.remoteAddress !== '127.0.0.1' ||
          req.headers.host !== host ||
          req.headers.origin !== 'http://' + host ||
          req.method !== 'POST' ||
          req.headers['x-masa-check'] !== '1'
        ) {
          res.writeHead(403).end()
          return
        }
        if (busy) {
          res.writeHead(409).end()
          return
        }
        busy = true
        try {
          if (decision || live || registration) {
            if (
              req.headers['content-type'] !== 'application/json' ||
              req.headers['x-masa-confirm'] !==
                (decision ? 'decision' : live ? 'run' : 'projects') ||
              !(Number(req.headers['content-length']) <= 10000)
            )
              return res.writeHead(400).end()
            let body = ''
            req.setEncoding('utf8')
            for await (const chunk of req) body += chunk
            let prompt, cwd, profile, base, literal, finalOnly
            try {
              const data = JSON.parse(body)
              if (decision) {
                const result = await edits.decide(data)
                return res
                  .writeHead(200, { 'Content-Type': 'application/json' })
                  .end(JSON.stringify(result))
              }
              if (registration) {
                const result = await projects.update(data)
                return res
                  .writeHead(200, { 'Content-Type': 'application/json' })
                  .end(JSON.stringify(result))
              }
              try {
                profile = await specialist(data.agentId)
              } catch {
                return res.writeHead(400).end()
              }
              finalOnly = data.finalOnly === true && data.file === undefined
              literal = data.literal === true
              prompt = literal ? data.prompt : data.prompt?.trim()
              cwd = await projects.target(data.projectId, data.branch)
              if (data.file !== undefined) {
                try {
                  base = await prepare(data, cwd)
                } catch {
                  return res.writeHead(415).end()
                }
                profile +=
                  '\n対象は ' +
                  base.file +
                  ' のみ。編集せず、このファイルを読み、最終回答には JSON オブジェクトのみを返す。末尾への追記なら必ず {"append":"追加する文章のみ"} とし、原文は含めない。その他の置換は {"before":"一意に一致する連続した原文","after":"置換後の内容"}。必要な周辺行を含む最小の1箇所。説明、コードフェンス不要。'
              }
            } catch {
              return res.writeHead(422).end()
            }
            if (
              typeof prompt !== 'string' ||
              !prompt.trim() ||
              prompt.length > 2000 ||
              (literal && !base)
            )
              return res.writeHead(400).end()
            const control = new globalThis.AbortController()
            res.once('close', () => control.abort())
            if (res.destroyed) return
            res.writeHead(200, {
              'Content-Type': 'application/x-ndjson; charset=utf-8',
            })
            const emit = (data) => {
              if (!res.destroyed) res.write(JSON.stringify(data) + '\n')
            }
            if (literal)
              emit({
                event: 'progress',
                text: '末尾への追記差分を作成中（AI通信なし）',
              })
            else emit({ event: 'progress', text: '認証と利用枠を確認中' })
            let answer = literal ? JSON.stringify({ append: prompt }) : ''
            let finalMessage
            let { status } = literal
              ? { status: 'completed' }
              : await execute(undefined, 120000, {
                  prompt,
                  profile,
                  cwd,
                  emit: (data) => {
                    if ((base || finalOnly) && data.event === 'delta') {
                      answer += data.text
                      return
                    }
                    emit(data)
                  },
                  onMessage: (text) => {
                    if (base) finalMessage = text
                  },
                  signal: control.signal,
                })
            if (finalOnly && status === 'completed')
              emit({ event: 'delta', text: finalMessage ?? answer })
            if (base && status === 'completed' && !control.signal.aborted) {
              try {
                emit(edits.propose(base, finalMessage ?? answer))
              } catch (err) {
                status = ['duplicate', 'mismatch', 'unchanged'].includes(
                  err?.message,
                )
                  ? err.message
                  : 'invalidProposal'
              }
            }
            emit({ event: 'end', status })
            return res.end()
          }
          const result = await check()
          res
            .writeHead(200, { 'Content-Type': 'application/json' })
            .end(JSON.stringify(result))
        } catch {
          if (res.headersSent) res.end()
          else res.writeHead(503).end()
        } finally {
          busy = false
        }
      })
    },
  }
}
