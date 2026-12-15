import { Live } from './Live'
import { Terminal } from 'lucide-react'
import { AgentIcon } from './AgentIcon'
import { ConnectionCheck } from './ConnectionCheck'
import { useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { motion, MotionConfig } from 'motion/react'
import {
  LayoutDashboard,
  Users,
  Columns3,
  History,
  FolderKanban,
  Settings,
  Layers,
  Plus,
  Menu,
  ArrowRight,
  Pencil,
  PanelLeft,
  Database,
  CalendarDays,
  ChevronRight,
} from 'lucide-react'
import { useTeam } from './store'
import { Board } from './Board'
import { Dialog, Editor, type Selection } from './Editor'
import { ActivityList, assigned, Metrics, Roster } from './Overview'
import './style.css'

const pages = [
  ['ダッシュボード', LayoutDashboard],
  ['エージェント', Users],
  ['タスク', Columns3],
  ['アクティビティ', History],
  ['プロジェクト', FolderKanban],
  ['設定', Settings],
  ...(import.meta.env.DEV ? [['Codex ライブ', Terminal] as const] : []),
] as const

function App() {
  const team = useTeam()
  const [page, setPage] = useState(0)
  const [project, filter] = useState('')
  const [selection, open] = useState<Selection | null>(null)
  const [mobile, menu] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const close = () => open(null)
  function go(index: number, id = '') {
    filter(id)
    setPage(index)
    menu(false)
    window.scrollTo(0, 0)
    requestAnimationFrame(() => heading.current?.focus())
  }
  const navigation = (
    <nav aria-label="メインメニュー">
      {pages.map(([label, Icon], i) => (
        <button
          key={label}
          aria-current={page === i ? 'page' : undefined}
          onClick={() => go(i)}
        >
          <Icon size={18} />
          {label}
          {i === 2 && <span className="count">{team.tasks.length}</span>}
        </button>
      ))}
    </nav>
  )
  const addTask = () =>
    open({
      id: '',
      title: '',
      description: '',
      agent: '',
      project,
      status: '未着手',
    })
  const projects = (
    <div className="projects">
      {team.projects.map((p, i) => {
        const tasks = team.tasks.filter((t) => t.project === p.id)
        const done = tasks.filter((t) => t.status === '完了').length
        const color = ['#a591ff', '#6bb6ff', '#54daba'][i % 3]
        return (
          <section key={p.id} className="panel project">
            <div className="flex gap-3 items-center">
              <FolderKanban color={color} size={19} />
              <h3>{p.name}</h3>
              <button
                aria-label={p.name + 'を編集'}
                className="ml-auto"
                onClick={() => open(p)}
              >
                <Pencil size={16} />
              </button>
            </div>
            <div className="track">
              <div
                style={{
                  background: color,
                  width: (tasks.length ? (done / tasks.length) * 100 : 0) + '%',
                }}
              />
            </div>
            <div className="flex justify-between items-center">
              <small>
                {done} / {tasks.length} 件完了
              </small>
              <button className="link" onClick={() => go(2, p.id)}>
                タスクを見る <ArrowRight size={14} />
              </button>
            </div>
          </section>
        )
      })}
      {!team.projects.length && <p>プロジェクトはありません。</p>}
    </div>
  )

  return (
    <>
      <aside>
        <div className="brand">
          <span>
            <Layers size={22} />
          </span>
          Masa AI Team
        </div>
        <div className="nav-label">ワークスペース</div>
        {navigation}
        <div className="local">
          <Database size={17} />
          ローカル保存
        </div>
      </aside>
      {mobile && (
        <Dialog title="メニュー" close={() => menu(false)}>
          {navigation}
        </Dialog>
      )}
      <main>
        <header>
          <button
            className="mobile"
            aria-label="メニューを開く"
            onClick={() => menu(true)}
          >
            <Menu size={20} />
          </button>
          <span className="crumb">
            <PanelLeft size={16} /> ワークスペース <ChevronRight size={14} />{' '}
            {pages[page][0]}
          </span>
          <span className="demo">
            {page === 6 ? '実接続 · 読み取り専用' : 'デモ環境・Codex未接続'}
          </span>
        </header>
        <div className="content">
          <div className="page-title">
            <div>
              <h1 tabIndex={-1} ref={heading}>
                {pages[page][0]}
              </h1>
              {page === 0 && (
                <p className="date">
                  <CalendarDays size={14} />
                  {new Date().toLocaleDateString('ja-JP', {
                    dateStyle: 'full',
                  })}
                </p>
              )}
            </div>
            {(page === 0 || page === 2) && (
              <button className="primary" onClick={addTask}>
                <Plus size={17} />
                タスクを追加
              </button>
            )}
            {page === 4 && (
              <button
                className="primary"
                onClick={() => open({ id: '', name: '' })}
              >
                <Plus size={17} />
                プロジェクトを追加
              </button>
            )}
          </div>
          {team.loadError && (
            <p role="alert">
              {team.loadError} <button onClick={() => go(5)}>設定へ</button>
            </p>
          )}
          <motion.div
            key={page}
            initial={{ y: 4 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.16 }}
          >
            {page === 0 && (
              <>
                <Metrics />
                <div className="summary">
                  <section className="panel">
                    <div className="section-head">
                      <h2>エージェントの状態</h2>
                      <button className="link" onClick={() => go(1)}>
                        すべて見る <ArrowRight size={14} />
                      </button>
                    </div>
                    <Roster compact open={open} />
                  </section>
                  <section className="panel">
                    <div className="section-head">
                      <h2>最近のアクティビティ</h2>
                      <button className="link" onClick={() => go(3)}>
                        すべて見る <ArrowRight size={14} />
                      </button>
                    </div>
                    <ActivityList limit={5} />
                  </section>
                </div>
                <div className="section-head plain">
                  <h2>プロジェクトの進捗</h2>
                  <button className="link" onClick={() => go(4)}>
                    管理する <ArrowRight size={14} />
                  </button>
                </div>
                {projects}
              </>
            )}
            {page === 1 && <Roster open={open} />}
            {page === 2 && (
              <>
                <select
                  className="mb-3"
                  aria-label="プロジェクトで絞り込み"
                  value={project}
                  onChange={(e) => filter(e.target.value)}
                >
                  <option value="">すべてのプロジェクト</option>
                  {team.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <Board project={project} onEdit={open} />
              </>
            )}
            {page === 3 && (
              <section className="panel pt-5">
                <ActivityList />
              </section>
            )}
            {page === 4 && projects}
            {import.meta.env.DEV && page === 6 && <Live />}
            {page === 5 && (
              <>
                {import.meta.env.DEV && <ConnectionCheck />}
                <section className="panel p-6 grid gap-4 justify-items-start">
                  <h2>デモデータの管理</h2>
                  <p>
                    初期データはサンプルです。稼働中の表示は進行中のタスクから算出し、実際のエージェントには接続しません。
                  </p>
                  <p>
                    変更はこのブラウザのローカルストレージに保存されます。秘密情報や個人情報は入力しないでください。
                  </p>
                  <p>
                    履歴には削除した項目の名前も含め、最新500件を保存します。初期化で履歴もサンプルに戻ります。
                  </p>
                  <button
                    className="secondary danger"
                    onClick={() => open('reset')}
                  >
                    デモデータを初期化
                  </button>
                </section>
              </>
            )}
          </motion.div>
        </div>
      </main>
      {selection &&
        (selection !== 'reset' && 'role' in selection ? (
          <Dialog
            title={selection.character + ' · ' + selection.name}
            close={close}
          >
            <div className="flex items-center gap-3">
              <AgentIcon agent={selection} />
              {selection.role}
            </div>
            <p className="muted my-4">{selection.job}</p>
            <h3>担当タスク</h3>
            {!assigned(team.tasks, selection.id).length && (
              <p>担当タスクはありません。</p>
            )}
            {assigned(team.tasks, selection.id).map((t) => (
              <button key={t.id} className="detail" onClick={() => open(t)}>
                {t.title}
                <small>{t.status}</small>
              </button>
            ))}
          </Dialog>
        ) : (
          <Editor item={selection} close={close} />
        ))}
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
)
