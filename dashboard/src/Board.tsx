import { AgentIcon } from './AgentIcon'
import { useRef, useState } from 'react'
import { agents } from './agents'
import { statuses, useTeam, type Task } from './store'

export function Board({
  project,
  onEdit,
}: {
  project: string
  onEdit: (task: Task) => void
}) {
  const { tasks, projects, saveTask } = useTeam()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const statusFilter = useRef<HTMLSelectElement>(null)
  const controls = useRef(new Map<string, HTMLSelectElement>())
  const term = query.trim().toLowerCase()
  const visible = tasks.filter(
    (task) =>
      (!project || task.project === project) &&
      (!status || task.status === status) &&
      task.title.toLowerCase().includes(term),
  )

  function move(task: Task, next: Task['status']) {
    const message = saveTask({ ...task, status: next })
    setError(message)
    if (message) return
    setNotice(`「${task.title}」を${next}に変更しました。`)
    requestAnimationFrame(() => {
      const target = controls.current.get(task.id) ?? statusFilter.current
      target?.focus()
    })
  }

  return (
    <section className="board" aria-label="タスクボード">
      <div className="board-tools">
        <input
          type="search"
          aria-label="タスク名で検索"
          placeholder="タスク名で検索"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select
          ref={statusFilter}
          aria-label="状態で絞り込み"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="">すべての状態</option>
          {statuses.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
        <span aria-live="polite">{visible.length}件</span>
      </div>
      {error && <p role="alert">{error}</p>}
      <p className="sr-only" role="status">
        {notice}
      </p>
      <div className="board-columns">
        {statuses.map((column) => {
          const items = visible.filter((task) => task.status === column)
          return (
            <section
              key={column}
              className="board-column"
              data-status={column}
              aria-label={column}
            >
              <h3>
                {column} <span>{items.length}</span>
              </h3>
              {items.length === 0 && (
                <p className="column-empty">該当するタスクはありません</p>
              )}
              {items.map((task) => (
                <article key={task.id} className="task-card">
                  <button
                    type="button"
                    className="task-edit"
                    onClick={() => onEdit(task)}
                  >
                    <small>
                      {projects.find((item) => item.id === task.project)
                        ?.name ?? '案件未割当'}
                    </small>
                    <strong>{task.title}</strong>
                    {task.description && (
                      <span className="task-description">
                        {task.description}
                      </span>
                    )}
                    <TaskAgent id={task.agent} />
                    <span className="sr-only">を編集</span>
                  </button>
                  <select
                    className="task-status"
                    aria-label={`${task.title}の状態`}
                    value={task.status}
                    ref={(node) => {
                      if (node) controls.current.set(task.id, node)
                      else controls.current.delete(task.id)
                    }}
                    onChange={(event) =>
                      move(task, event.target.value as Task['status'])
                    }
                  >
                    {statuses.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </article>
              ))}
            </section>
          )
        })}
      </div>
    </section>
  )
}

function TaskAgent({ id }: { id: string }) {
  const agent = agents.find((a) => a.id === id)
  return (
    <span className="task-agent">
      {agent ? (
        <>
          <AgentIcon agent={agent} />
          {agent.character} · {agent.name}
        </>
      ) : (
        '担当未割当'
      )}
    </span>
  )
}
