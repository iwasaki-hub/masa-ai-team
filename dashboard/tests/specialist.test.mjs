import { test, expect } from 'vitest'
import { specialist } from '../server/specialist.mjs'
import { liveSession } from '../server/live.mjs'
import { agents } from '../src/agents'
test.each(agents)(
  'loads only $character and retains read-only policy',
  async (agent) => {
    const profile = await specialist(agent.id)
    const sent = []
    liveSession(
      { profile, emit: () => {} },
      (m) => sent.push(m),
      () => {},
    ).start([{ used: 1 }])
    expect(sent).toHaveLength(1)
    expect(sent[0].params.sandbox).toBe('read-only')
    expect(sent[0].params.developerInstructions).toContain('担当は ' + agent.id)
    expect(sent[0].params.developerInstructions).toContain('読み取り専用')
  },
)
test.each(['../builder', 'unknown', '', null])(
  'invalid role %s',
  async (id) => {
    await expect(specialist(id)).rejects.toThrow()
  },
)
