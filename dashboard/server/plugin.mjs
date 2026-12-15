import { probe } from './probe.mjs'
export function connectionCheck(check = probe, execute = probe) {
  let busy = false
  return {
    name: 'masa-local-check',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const live = req.url === '/__masa/run'
        res.setHeader('X-Frame-Options', 'DENY')
        if (!live && req.url !== '/__masa/check') return next()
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
          if (live) {
            if (
              req.headers['content-type'] !== 'application/json' ||
              req.headers['x-masa-confirm'] !== 'run' ||
              !(Number(req.headers['content-length']) <= 10000)
            )
              return res.writeHead(400).end()
            let body = ''
            req.setEncoding('utf8')
            for await (const chunk of req) body += chunk
            let prompt
            try {
              prompt = JSON.parse(body)?.prompt?.trim()
            } catch {
              prompt = ''
            }
            if (!prompt || prompt.length > 2000) return res.writeHead(400).end()
            const control = new globalThis.AbortController()
            res.once('close', () => control.abort())
            if (res.destroyed) return
            res.writeHead(200, {
              'Content-Type': 'application/x-ndjson; charset=utf-8',
            })
            const emit = (data) => {
              if (!res.destroyed) res.write(JSON.stringify(data) + '\n')
            }
            emit({ event: 'progress', text: '認証と利用枠を確認中' })
            const { status } = await execute(undefined, 120000, {
              prompt,
              emit,
              signal: control.signal,
            })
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
