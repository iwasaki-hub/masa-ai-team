import { relative } from 'node:path'
// A single ephemeral, read-only turn. Never forward raw RPC payloads.
export function liveSession(
  { prompt, emit, onMessage, cwd, profile = '' },
  send,
  finish,
) {
  let threadId, turnId
  let stage = 4
  const streamed = new Set()
  function stop() {
    if (threadId && turnId)
      send({ id: 6, method: 'turn/interrupt', params: { threadId, turnId } })
  }
  function start(windows) {
    if (
      !windows.length ||
      windows.some((w) => w.resetsAt && w.resetsAt * 1000 <= Date.now())
    )
      return finish('unknown')
    const peak = Math.max(...windows.map((w) => w.used))
    if (peak >= 90) return finish('limited')
    emit({
      event: 'progress',
      text:
        peak >= 80
          ? '利用率80%以上 · 1件のみ実行'
          : '認証・利用枠を確認しました',
    })
    send({
      id: 4,
      method: 'thread/start',
      params: {
        cwd,
        ephemeral: true,
        sandbox: 'read-only',
        approvalPolicy: 'never',
        modelProvider: 'openai',
        config: {
          mcp_servers: {},
          'features.multi_agent': false,
          'features.apps': false,
          web_search: 'disabled',
        },
        developerInstructions:
          profile +
          '\n' +
          '日本語で簡潔に回答。読み取り専用。外部連携、再委任、秘密情報の取得や表示は禁止。',
      },
    })
  }
  function handle({ id, method, result, error, params: p }) {
    if (method && id != null) return finish('failed')
    if (!method) {
      if (id !== stage) return
      if (error || !result) return finish('failed')
      if (stage === 4) {
        threadId = result.thread?.id
        if (
          !threadId ||
          (cwd &&
            (typeof result.cwd !== 'string' ||
              relative(cwd, result.cwd) !== '')) ||
          result.sandbox?.type !== 'readOnly' ||
          result.modelProvider !== 'openai'
        )
          return finish('failed')
        stage = 5
        emit({ event: 'progress', text: '読み取り専用で依頼を送信' })
        send({
          id: 5,
          method: 'turn/start',
          params: {
            cwd,
            threadId,
            input: [{ type: 'text', text: prompt }],
            approvalPolicy: 'never',
            sandboxPolicy: { type: 'readOnly', networkAccess: false },
          },
        })
      } else if (stage === 5) {
        turnId = result.turn?.id
        if (!turnId) return finish('failed')
        stage = 0
      }
      return
    }
    if (!turnId || p?.threadId !== threadId) return
    if (method === 'turn/completed' && p.turn?.id === turnId)
      return finish(p.turn.status === 'completed' ? 'completed' : 'failed')
    if (p.turnId !== turnId) return
    if (method === 'item/agentMessage/delta' && typeof p.delta === 'string') {
      streamed.add(p.itemId)
      emit({ event: 'delta', text: p.delta })
    }
    if (method === 'item/started' && p.item?.type === 'commandExecution')
      emit({ event: 'progress', text: 'コマンドを実行中' })
    if (method === 'item/completed' && p.item?.type === 'agentMessage') {
      if (typeof p.item.text === 'string') onMessage?.(p.item.text)
      if (!streamed.has(p.item.id) && typeof p.item.text === 'string')
        emit({ event: 'delta', text: p.item.text })
      emit({ event: 'delta', text: '\n' })
    }
  }
  return { start, handle, stop }
}
