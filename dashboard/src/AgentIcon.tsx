import type { agents } from './agents'

export function AgentIcon({ agent }: { agent: (typeof agents)[number] }) {
  return (
    <span
      aria-hidden="true"
      className="avatar"
      style={{ color: agent.color, backgroundPosition: agent.position }}
    />
  )
}
