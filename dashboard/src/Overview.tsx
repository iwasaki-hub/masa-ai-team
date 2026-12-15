import {
  ArrowUpRight,
  Bot,
  Check,
  CircleCheck,
  CircleDashed,
  ListTodo,
  Pencil,
  Plus,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import { agents } from './agents'
import { useTeam, type Task } from './store'

type Agent = (typeof agents)[number]
export function assigned(tasks: Task[], id: string) {
  return tasks.filter((t) => t.agent === id)
}
export function AgentIcon({ agent: a }: { agent: Agent }) {
  return (
    <span className="avatar" style={{ color: a.color }}>
      <a.icon size={19} />
    </span>
  )
}

export function Metrics() {
  const { tasks } = useTeam()
  const active = tasks.filter((t) => t.status === '進行中')
  const done = tasks.filter((t) => t.status === '完了').length
  const count = new Set(active.map((t) => t.agent).filter(Boolean)).size
  const stats: [string, LucideIcon, number, string, number, string][] = [
    [
      '稼働中のエージェント',
      Bot,
      count,
      '/ 6',
      count / agents.length,
      '#a591ff',
    ],
    ['総タスク', ListTodo, tasks.length, '件', tasks.length ? 1 : 0, '#76b6ff'],
    [
      '進行中',
      CircleDashed,
      active.length,
      '件',
      active.length / tasks.length,
      '#f6b76b',
    ],
    ['完了', CircleCheck, done, '件', done / tasks.length, '#54daba'],
  ]
  return (
    <div className="metrics">
      {stats.map(([label, Icon, n, unit, ratio, color]) => (
        <div className="panel stat" key={label}>
          <div className="flex items-center gap-2">
            <Icon size={17} color={color} />
            {label}
          </div>
          <div className="flex items-end justify-between">
            <div>
              <strong>{n}</strong> {unit}
            </div>
            <svg
              width="46"
              height="46"
              viewBox="0 0 46 46"
              aria-hidden="true"
              style={{ color }}
            >
              {Array.from({ length: 32 }, (_, i) => (
                <path
                  key={i}
                  d="M23 2v7"
                  stroke={i < Math.round((ratio || 0) * 32) ? color : '#353741'}
                  strokeWidth="2.1"
                  transform={'rotate(' + i * 11.25 + ' 23 23)'}
                />
              ))}
            </svg>
          </div>
        </div>
      ))}
    </div>
  )
}

export function Roster({
  open,
  compact = false,
}: {
  open: (a: Agent) => void
  compact?: boolean
}) {
  const tasks = useTeam((s) => s.tasks)
  return (
    <div className={compact ? 'roster' : 'agent-grid'}>
      {agents.map((a) => {
        const queue = assigned(tasks, a.id).filter((t) => t.status !== '完了')
        const current = queue.find((t) => t.status === '進行中')
        return (
          <button
            key={a.id}
            className={compact ? 'agent-row' : 'panel agent-box'}
            onClick={() => open(a)}
          >
            <AgentIcon agent={a} />
            <span>
              <strong>{a.name}</strong>
              <small>{a.role}</small>
            </span>
            <span className={current ? 'badge active' : 'badge'}>
              {current ? '稼働中' : '待機中'}
            </span>
            {compact ? (
              <span className="truncate muted">{current?.title ?? '—'}</span>
            ) : (
              <>
                <p>{a.job}</p>
                <small>未完了 {queue.length} 件</small>
              </>
            )}
            <ArrowUpRight size={16} className="muted" />
          </button>
        )
      })}
    </div>
  )
}

export function ActivityList({ limit }: { limit?: number }) {
  const activities = useTeam((s) => s.activities)
  return (
    <ol className="timeline">
      {activities.slice(0, limit).map((entry) => {
        const [Icon, color] = entry.message.endsWith('完了に変更しました')
          ? [Check, '#54daba']
          : entry.message.endsWith('追加しました')
            ? [Plus, '#a591ff']
            : entry.message.endsWith('削除しました')
              ? [Trash2, '#ff929c']
              : [Pencil, '#76b6ff']
        return (
          <li key={entry.id}>
            <span className="event" style={{ color }}>
              <Icon size={15} />
            </span>
            <div>
              {entry.message}
              <small>
                {new Date(entry.time).toLocaleString('ja-JP', {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </small>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
