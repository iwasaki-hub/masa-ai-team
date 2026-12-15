import { probe } from './probe.mjs'
export function connectionCheck(check = probe) {
  let busy = false
  return {
    name: 'masa-local-check',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url !== '/__masa/check') return next()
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
          const result = await check()
          res
            .writeHead(200, { 'Content-Type': 'application/json' })
            .end(JSON.stringify(result))
        } catch {
          res.writeHead(503).end()
        } finally {
          busy = false
        }
      })
    },
  }
}
