import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  siGithub,
  siNodedotjs,
  siDocker,
  siPnpm,
  siGit,
  siTypescript,
  siNextdotjs,
  siPython,
  siNpm,
  type SimpleIcon,
} from 'simple-icons'
import {
  LayoutDashboard,
  Wrench,
  History,
  Search,
  Settings,
  FolderOpen,
  ChevronDown,
  GitBranch,
  Clock3,
  RefreshCw,
  Download,
  ChevronRight,
  Check,
  TriangleAlert,
  X,
  SlidersHorizontal,
  Info,
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  Package,
  Box,
  LockKeyhole,
  FileCode2,
  Globe,
  ShieldCheck,
  Clipboard,
  Copy,
  Minus,
  ArrowLeft,
  FileText,
  FileJson,
  Trash2,
  GitCompareArrows,
} from 'lucide-react'
import {
  actions,
  example,
  markdown,
  metrics,
  type Status,
  type Check as Result,
  type Report,
} from './engine'
import { embedded, save, choose, fromDirectory, fromList, type Directory } from './input'
import { PackageBar, PackageMap } from './WorkspacePanel'
import { combined, scopes } from './workspace'
import './style.css'

const tabs = ['Overview', 'Fix plan', 'History'] as const
const statuses: Status[] = ['Passed', 'Warning', 'Failed', 'Skipped']
type Tab = (typeof tabs)[number]
type Modal =
  | 'map'
  | 'diff'
  | 'project'
  | 'settings'
  | 'commands'
  | 'score'
  | 'snapshot'
  | 'export'
  | 'filter'
  | 'clear'
  | Result
  | null
const stamp = (t: number) =>
  new Date(t).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  })
function age(t: number) {
  const m = Math.floor((Date.now() - t) / 60000)
  return m < 1
    ? 'just now'
    : m < 60
      ? m + 'm ago'
      : m < 1440
        ? Math.floor(m / 60) + 'h ago'
        : stamp(t)
}
function Logo() {
  return (
    <svg width="36" height="34" viewBox="0 0 36 32" aria-hidden="true">
      <path d="M0 29 15 3Q17 0 19 3L21 6 8 29Z" fill="#60efc1" />
      <path d="M12 29 23 9 35 29H27.5L23 21 19 29Z" fill="#60efc1" />
    </svg>
  )
}
function Brand({ icon, color }: { icon: SimpleIcon; color?: string }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill={color || 'currentColor'}
      aria-hidden="true"
    >
      <path d={icon.path} />
    </svg>
  )
}
function Mark({ c }: { c: Result }) {
  const icons: Record<string, ReactNode> = {
    node: <Brand icon={siNodedotjs} color="#77ca65" />,
    manager: c.summary.startsWith('pnpm') ? (
      <Brand icon={siPnpm} color="#f8b944" />
    ) : c.summary.startsWith('npm') ? (
      <Brand icon={siNpm} color="#ff665d" />
    ) : (
      <Package />
    ),
    env: <span className="env">.env</span>,
    docker: <Brand icon={siDocker} color="#2aabff" />,
    git: <Brand icon={siGit} color="#ff6347" />,
    python: <Brand icon={siPython} color="#ffcf56" />,
    ts: <Brand icon={siTypescript} color="#409bff" />,
    framework: c.summary.includes('Next.js') ? <Brand icon={siNextdotjs} /> : <Box />,
    port: <Globe color="#a697ff" />,
    docs: <BookOpen />,
    ignore: <ShieldCheck />,
    lock: <LockKeyhole />,
    deps: <Package color="#8cc6ff" />,
  }
  return <span className="mark">{icons[c.id] || <FileCode2 />}</span>
}
function Badge({ status: s }: { status: Status }) {
  return (
    <span className={'badge ' + s}>
      {s === 'Warning' ? (
        <TriangleAlert size={14} />
      ) : (
        <i>{s === 'Passed' ? <Check /> : s === 'Failed' ? <X /> : <Minus />}</i>
      )}
      {s}
    </span>
  )
}
function Gauge({ r, select, info }: { r: Report; select: (s: Status) => void; info: () => void }) {
  const m = metrics(r)
  return (
    <section className="card gauge">
      <div className="cardHead">
        <h2>Readiness score</h2>
        <button className="icon" aria-label="About readiness" onClick={info}>
          <Info size={17} />
        </button>
      </div>
      <div className="dial">
        <svg viewBox="0 0 264 156" aria-hidden="true">
          {Array.from({ length: 65 }, (_, i) => (
            <line
              key={i}
              x1="132"
              x2="132"
              y1="9"
              y2="31"
              strokeWidth="3.4"
              strokeLinecap="round"
              transform={'rotate(' + (-101 + (202 * i) / 64) + ' 132 128)'}
              className={i < Math.round((65 * m.score) / 100) ? 'lit' : ''}
            />
          ))}
        </svg>
        <div className="score">
          {m.score}
          <span>%</span>
        </div>
        <p>
          {m.passed} of {m.total} checks passed
        </p>
      </div>
      <div className="counts">
        {statuses.slice(0, 3).map((s, i) => (
          <button key={s} className={s} onClick={() => select(s)}>
            <b>{[m.passed, m.warnings, m.failed][i]}</b>
            <span>
              <i />
              {i === 1 ? 'Warnings' : s}
            </span>
          </button>
        ))}
      </div>
      {r.checks.length !== m.total && (
        <button className="skipped" onClick={() => select('Skipped')}>
          {r.checks.length - m.total} skipped · Run CLI to verify <ChevronRight size={14} />
        </button>
      )}
    </section>
  )
}
function Code({ value, copy }: { value: string; copy: (s: string) => void }) {
  return (
    <div className="code">
      <code>{value}</code>
      <button className="icon" aria-label={'Copy ' + value} onClick={() => copy(value)}>
        <Copy size={16} />
      </button>
    </div>
  )
}
function Dialog({
  children,
  close,
  title,
}: {
  children: ReactNode
  close: () => void
  title: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    d.querySelector('input')?.focus()
    return () => d.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialogBody">
        <div className="cardHead">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
const initial = embedded() || example()
const defaultPrefs = { keep: false, compact: false, motion: true }
function stored<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('rp-' + key) || 'null') ?? fallback
  } catch {
    return fallback
  }
}
function App() {
  const [prefs, setPrefs] = useState(() => stored('prefs', defaultPrefs))
  const [history, setHistory] = useState<Report[]>(() =>
    [initial, ...(prefs.keep ? stored<Report[]>('history', []) : [])].slice(0, 20),
  )
  const [root, setReport] = useState(initial)
  const [scope, setScope] = useState('')
  const [include, setInclude] = useState(true)
  const r = root.members?.find((item) => item.name === scope) ?? root
  const summary = combined(root)
  const switchPackage = (item: Report) => {
    setScope(item === root ? '' : item.name)
    go('Overview')
  }
  const [tab, setTab] = useState<Tab>('Overview')
  const [modal, setModal] = useState<Modal>(null)
  const [query, setQuery] = useState(''),
    [find, setFind] = useState(''),
    [search, setSearch] = useState(false)
  const [filter, setFilter] = useState<Status | 'All'>('All')
  const [busy, setBusy] = useState(false),
    [toast, setToast] = useState('')
  const [error, setError] = useState('')
  const [baseline, setBaseline] = useState<Report>()
  const [dir, setDir] = useState<Directory>()
  const [dirInclude, setDirInclude] = useState(true)
  const [pulse, tick] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const pending = actions(r)
  const close = () => {
    setModal(null)
    setError('')
    setFind('')
  }
  const say = (s: string) => {
    setToast(s)
    tick((n) => n + 1)
  }
  const reset = () => {
    setQuery('')
    setSearch(false)
    setFilter('All')
  }
  const go = (t: Tab) => {
    if (t === 'History') setScope('')
    close()
    reset()
    setTab(t)
    window.scrollTo(0, 0)
  }
  const open = (m: Modal) => {
    setFind('')
    setError('')
    setModal(m)
  }
  const copy = async (s: string) => {
    try {
      await navigator.clipboard.writeText(s)
      say('Copied to clipboard')
    } catch {
      say('Clipboard unavailable. Select the text to copy it.')
    }
  }
  useEffect(() => {
    const id = setTimeout(() => setToast(''), 2900)
    return () => clearTimeout(id)
  }, [pulse])
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 30000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem('rp-prefs', JSON.stringify(prefs))
      if (prefs.keep)
        localStorage.setItem(
          'rp-history',
          JSON.stringify(history.filter((item) => item.kind !== 'Demo')),
        )
      else localStorage.removeItem('rp-history')
    } catch {
      if (prefs.keep) say('Browser storage unavailable')
    }
  }, [prefs, history])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        open('commands')
      }
      if (e.key === 'Escape' && !modal) {
        reset()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [modal])
  const show = (result: Report, folder?: Directory, record = true) => {
    setReport(result)
    if (!record || result.name !== root.name || !result.members?.some((m) => m.name === scope))
      setScope('')
    setDir(folder)
    go('Overview')
    if (record) setHistory((h) => [result, ...h].slice(0, 20))
  }
  async function run(request: () => Promise<Report>, folder?: Directory, mode = dirInclude) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const [result] = await Promise.all([
        request(),
        new Promise((ok) => setTimeout(ok, prefs.motion ? 650 : 0)),
      ])
      if (folder) setDirInclude(mode)
      show(result, folder)
      say(
        result.kind === 'Demo'
          ? 'Demo scan complete'
          : combined(result).checks.length + ' checks completed',
      )
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        open('project')
        setError((e as Error).message)
      }
    } finally {
      setBusy(false)
    }
  }
  async function browse() {
    if (choose && window.top === window.self) {
      try {
        const folder = await choose()
        await run(() => fromDirectory(folder, include), folder, include)
        return
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    }
    input.current?.click()
  }
  function rescan() {
    if (r.kind === 'Demo') run(async () => example())
    else if (r.kind === 'CLI') open('snapshot')
    else if (dir) run(() => fromDirectory(dir, dirInclude), dir)
    else open('project')
  }
  const select = (s: Status | 'All') => {
    go('Overview')
    setFilter(s)
  }
  const download = (json: boolean) => {
    save(
      root.name + (json ? '-report.json' : '-setup.md'),
      json ? JSON.stringify(root, null, 2) : markdown(root),
    )
    close()
    say('Report exported')
  }
  const filtered = r.checks.filter(
    (c) =>
      (filter === 'All' || c.status === filter) &&
      [c.title, c.summary, c.source, c.detail]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  const commands: [string, () => void, ReactNode][] = [
    ...(root.members
      ? scopes(root).map((item): [string, () => void, ReactNode] => [
          'Switch to ' + (item === root ? 'root' : item.name),
          () => switchPackage(item),
          <Package />,
        ])
      : []),
    ['Open project', () => open('project'), <FolderOpen />],
    [
      'Run scan',
      () => {
        close()
        rescan()
      },
      <RefreshCw />,
    ],
    ['Show failed checks', () => select('Failed'), <SlidersHorizontal />],
    ['View fix plan', () => go('Fix plan'), <Wrench />],
    ['Scan history', () => go('History'), <History />],
    ['Export report', () => open('export'), <Download />],
    ['Settings', () => open('settings'), <Settings />],
    ...r.checks.map((c): [string, () => void, ReactNode] => [
      c.title,
      () => open(c),
      <Mark c={c} />,
    ]),
  ]
  const matches = commands.filter(([n]) => n.toLowerCase().includes(find.toLowerCase()))
  const titles = {
    map: 'Workspace map',
    diff: 'Scan comparison',
    project: 'Open project',
    commands: 'Command menu',
    settings: 'Settings',
    score: 'How readiness works',
    snapshot: 'Refresh CLI report',
    export: 'Export report',
    filter: 'Filter checks',
    clear: 'Clear scan history?',
  }
  const fixTitle = (c: Result) =>
    (
      ({
        env: 'Configure environment variables',
        port: 'Resolve port conflict',
        docker: 'Check Docker installation',
        deps: 'Install dependencies',
        node: 'Review Node.js version',
        lock: 'Review lockfile',
        sync: 'Reconcile workspace lockfile',
        config: 'Review optional key settings',
        docs: 'Write setup instructions',
      }) as Record<string, string>
    )[c.id] || 'Review ' + c.title
  const differences = baseline
    ? [...new Set([...baseline.checks, ...summary.checks].map((c) => c.id))]
        .map((id) => ({
          before: baseline.checks.find((c) => c.id === id),
          after: summary.checks.find((c) => c.id === id),
        }))
        .filter(
          ({ before, after }) =>
            before?.status !== after?.status ||
            before?.summary !== after?.summary ||
            before?.detail !== after?.detail,
        )
    : []
  const blank = (c: Result) =>
    c.missing && (
      <>
        <h3>Missing keys</h3>
        <Code value={c.missing.map((k) => k + '=').join('\n')} copy={copy} />
      </>
    )
  const toastEl = toast && (
    <div role="status" className="toast">
      {toast}
    </div>
  )
  return (
    <div
      className={
        (prefs.compact ? 'compact ' : '') + (!prefs.motion ? 'still ' : '') + (busy ? 'busy' : '')
      }
    >
      <input
        type="file"
        hidden
        multiple
        ref={input}
        {...{ webkitdirectory: '' }}
        onChange={(e) => {
          const el = e.target
          if (el.files?.length)
            run(() => fromList(el.files!, include)).finally(() => {
              el.value = ''
            })
        }}
      />
      <header>
        <div className="wrap bar">
          <button className="logo" onClick={() => go('Overview')}>
            <Logo />
            RepoPilot
          </button>
          <nav>
            {tabs.map((t, i) => (
              <button key={t} className={t === tab ? 'active' : ''} onClick={() => go(t)}>
                {[<LayoutDashboard />, <Wrench />, <History />][i]}
                {t}
                {i === 1 && pending.length > 0 && <span className="counter">{pending.length}</span>}
              </button>
            ))}
          </nav>
          <div className="tools">
            <button
              className="shortcut"
              aria-label="Search commands ⌘ K"
              onClick={() => open('commands')}
            >
              <Search size={17} />
              <kbd>⌘ K</kbd>
            </button>
            <button className="icon" aria-label="Settings" onClick={() => open('settings')}>
              <Settings size={19} />
            </button>
            <button className="btn open" onClick={() => open('project')}>
              <FolderOpen />
              Open project
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <section className="hero">
          <div className="art" />
          <div className="scene" />
          <div className="heroText">
            <button className="project" onClick={() => open('project')}>
              <Brand icon={siGithub} />
              <h1>{root.name}</h1>
              <ChevronDown size={21} />
            </button>
            <div className="meta">
              {r.branch && (
                <>
                  <span>
                    <GitBranch />
                    {r.branch}
                  </span>
                  <i />
                </>
              )}
              <span title={stamp(r.time)}>
                <Clock3 />
                <span className="time">Scanned {age(r.time)}</span>
              </span>
              <em>{r.kind === 'Demo' ? 'Demo' : r.kind === 'CLI' ? 'CLI report' : 'Local'}</em>
            </div>
            <div className="buttons">
              <button className="btn primary" onClick={rescan} disabled={busy}>
                <RefreshCw className="spin" />
                {busy ? 'Scanning…' : 'Run scan'}
              </button>
              <button className="btn export" onClick={() => open('export')}>
                <Download />
                Export
                <ChevronDown />
              </button>
            </div>
          </div>
        </section>
        {root.members && tab !== 'History' && (
          <PackageBar root={root} current={r} select={switchPackage} open={() => open('map')} />
        )}
        <div className="grid">
          <div className="column">
            {tab === 'Overview' && (
              <section className="card checks">
                <div className="cardHead">
                  <h2>
                    Preflight checks <span className="counter">{r.checks.length}</span>
                  </h2>
                  <div className="rowTools">
                    <button
                      className="icon"
                      aria-label="Search checks"
                      onClick={() => {
                        setSearch(!search)
                        setQuery('')
                      }}
                    >
                      {search ? <X /> : <Search />}
                    </button>
                    <button
                      className={'btn small ' + (filter !== 'All' ? 'filtered' : '')}
                      onClick={() => open('filter')}
                    >
                      <SlidersHorizontal />
                      {filter === 'All' ? 'Filter' : filter}
                      <ChevronDown />
                    </button>
                  </div>
                </div>
                {search && (
                  <input
                    autoFocus
                    className="search"
                    placeholder="Search checks, files or findings…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                )}
                {filtered.map((c) => (
                  <button className="check" key={c.id} onClick={() => open(c)}>
                    <Mark c={c} />
                    <div className="label">
                      <strong>{c.title}</strong>
                      <span>{c.summary}</span>
                    </div>
                    <Badge status={c.status} />
                    <ChevronRight className="chev" />
                  </button>
                ))}
                {!filtered.length && (
                  <div className="empty">
                    No matching checks.
                    <button className="link" onClick={reset}>
                      Clear filters
                    </button>
                  </div>
                )}
              </section>
            )}
            {tab === 'Fix plan' && (
              <section className="card plan">
                <div className="cardHead">
                  <h2>
                    Fix plan <span className="counter">{pending.length}</span>
                  </h2>
                  <button
                    className="btn small"
                    onClick={() => copy(markdown({ ...r, members: undefined }))}
                  >
                    <Copy />
                    Copy plan
                  </button>
                </div>
                {pending.length === 0 && (
                  <p className="empty">No issues found in measured checks.</p>
                )}
                {pending.map((c, i) => (
                  <div className="step" key={c.id}>
                    <button onClick={() => open(c)}>
                      <small>{String(i + 1).padStart(2, '0')}</small>
                      <strong>{fixTitle(c)}</strong>
                      <ArrowUpRight size={17} />
                    </button>
                    <p>{c.detail}</p>
                    <p>{c.fix}</p>
                    {blank(c)}
                    {c.command && <Code value={c.command} copy={copy} />}
                  </div>
                ))}
                {r.start && (
                  <div className="step">
                    <h3>Start the project</h3>
                    <p>
                      {r !== root && (
                        <>
                          From <code>{r.name}</code>, use the package script.{' '}
                        </>
                      )}
                      After resolving issues, review the project scripts before running this
                      command.
                    </p>
                    <Code value={r.start} copy={copy} />
                  </div>
                )}
                <div className="step">
                  <button className="link" onClick={() => go('Overview')}>
                    <ArrowLeft />
                    Back to checks
                  </button>
                </div>
              </section>
            )}
            {tab === 'History' && (
              <section className="card">
                <div className="cardHead">
                  <h2>Scan history</h2>
                  <button
                    className="btn small"
                    disabled={!history.length}
                    onClick={() => open('clear')}
                  >
                    <Trash2 />
                    Clear
                  </button>
                </div>
                {history.map((item, i) => (
                  <div className="entry" key={i}>
                    <button
                      className="check"
                      onClick={() => show(item, item === root ? dir : undefined, false)}
                    >
                      <span className="mark">
                        <History />
                      </span>
                      <div className="label">
                        <strong>
                          {item.name} <em>{item.kind}</em>
                        </strong>
                        <span>
                          {stamp(item.time)} · {actions(combined(item)).length} issues
                        </span>
                      </div>
                      <strong>{metrics(combined(item)).score}%</strong>
                      <ChevronRight className="chev" />
                    </button>
                    {root.name === item.name && item !== root && (
                      <button
                        className="icon compare"
                        title="Compare with open report"
                        aria-label="Compare with open report"
                        onClick={() => {
                          setBaseline(combined(item))
                          open('diff')
                        }}
                      >
                        <GitCompareArrows size={18} />
                      </button>
                    )}
                  </div>
                ))}
                <p className="empty">
                  {prefs.keep
                    ? 'Keeps up to 20 reports in this browser.'
                    : 'History is cleared when you reload. Change this in settings.'}
                </p>
              </section>
            )}
          </div>
          <aside>
            <Gauge r={r} select={select} info={() => open('score')} />
            <section className="card quick">
              <div className="cardHead">
                <h2>
                  <Wrench size={17} />
                  Quick fixes
                </h2>
                <button aria-label="Open fix plan" className="icon" onClick={() => go('Fix plan')}>
                  <ArrowUpRight size={19} />
                </button>
              </div>
              {pending.slice(0, 3).map((c) => (
                <button key={c.id} className={'fix ' + c.status} onClick={() => open(c)}>
                  <i />
                  {fixTitle(c)}
                  <ChevronRight />
                </button>
              ))}
              {!pending.length && <p className="empty">No pending fixes</p>}
              <button className="view" onClick={() => go('Fix plan')}>
                View fix plan <ArrowRight size={16} />
              </button>
            </section>
            {!!r.stack.length && (
              <section className="card stack">
                <h2>Detected stack</h2>
                <div>
                  {r.stack.map((s) => (
                    <em key={s}>{s}</em>
                  ))}
                </div>
              </section>
            )}
          </aside>
        </div>
        <footer>
          <span>
            <ShieldCheck size={15} />
            Local processing · No uploads
          </span>
          <button onClick={() => open('commands')}>
            Command menu <kbd>⌘ K</kbd>
          </button>
        </footer>
      </main>
      {modal && (
        <Dialog
          key={typeof modal === 'string' ? modal : modal.id}
          title={typeof modal === 'string' ? titles[modal] : modal.title}
          close={close}
        >
          {modal === 'map' && <PackageMap root={root} current={r} select={switchPackage} />}
          {modal === 'project' && (
            <>
              <p>
                Choose a project root. RepoPilot reads supported setup files in your browser.
                Nothing is uploaded or executed.
              </p>
              <label className="include">
                <input
                  type="checkbox"
                  checked={include}
                  onChange={(e) => setInclude(e.target.checked)}
                />
                Include declared workspace packages
              </label>
              <button className="btn primary wide" disabled={busy} onClick={browse}>
                <FolderOpen />
                {busy ? 'Scanning…' : 'Choose folder'}
              </button>
              {error && <p className="error">{error}</p>}
              <h3>Machine checks</h3>
              <p>
                Browsers can’t inspect installed tools or ports. For a full local scan, run the
                built CLI from RepoPilot and open the generated report.
              </p>
              <Code
                value="node dist/repopilot.cjs check ./my-project --workspace --html report.html"
                copy={copy}
              />
              <button className="option" onClick={() => show(example())}>
                <Brand icon={siGithub} />
                orbit-web <em>Demo</em>
                <ChevronRight />
              </button>
            </>
          )}
          {modal === 'settings' && (
            <>
              {(
                [
                  ['compact', 'Compact check rows'],
                  ['motion', 'Interface animations'],
                  ['keep', 'Save history in this browser'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  className="option"
                  role="switch"
                  aria-checked={prefs[k]}
                  onClick={() => setPrefs({ ...prefs, [k]: !prefs[k] })}
                >
                  {label}
                  <span className="toggle" />
                </button>
              ))}
              <p>
                Saved reports include project names, findings, and missing key names. Turning off
                saved history removes stored reports on this origin.
              </p>
            </>
          )}
          {modal === 'score' && (
            <>
              <p>
                Readiness is the percentage of measured checks that passed, rounded to the nearest
                whole number. Warnings and failures each count as one unresolved check. Skipped
                checks are excluded.
              </p>
              <p>
                This estimates setup readiness. It does not run the application or guarantee a
                successful build.
              </p>
              <button className="btn wide" onClick={() => open('project')}>
                How to run machine checks
              </button>
            </>
          )}
          {modal === 'commands' && (
            <>
              <input
                className="search"
                autoFocus
                value={find}
                placeholder="Find a command or check…"
                onChange={(e) => setFind(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') matches[0]?.[1]()
                }}
              />
              {matches.map(([n, action, icon]) => (
                <button key={n} className="option" onClick={action}>
                  {icon}
                  {n}
                  <ChevronRight />
                </button>
              ))}
              {!matches.length && <p>No results</p>}
            </>
          )}
          {modal === 'snapshot' && (
            <>
              <p>
                This report is a snapshot. Re-run the CLI with a fresh filename to measure your
                machine again.
              </p>
              <Code
                value="node dist/repopilot.cjs check ./my-project --workspace --html updated.html"
                copy={copy}
              />
              <button className="btn wide" onClick={() => open('project')}>
                Open a folder instead
              </button>
            </>
          )}
          {modal === 'export' && (
            <>
              <p>
                {root.members ? 'All packages are included. ' : ''}Exports include project metadata,
                findings, and missing key names. Review before sharing.
              </p>
              <button className="option" onClick={() => download(false)}>
                <FileText />
                Markdown setup guide
                <Download />
              </button>
              <button className="option" onClick={() => download(true)}>
                <FileJson />
                JSON report
                <Download />
              </button>
              <button
                className="option"
                onClick={() => {
                  close()
                  copy(markdown(root))
                }}
              >
                <Clipboard />
                Copy as Markdown
                <Copy />
              </button>
            </>
          )}
          {modal === 'filter' &&
            (['All', ...statuses] as const).map((s) => (
              <button className="option" key={s} onClick={() => select(s)}>
                {s === 'All' ? 'All checks' : s}
                <span>
                  {s === 'All' ? r.checks.length : r.checks.filter((c) => c.status === s).length}
                </span>
                {s === filter ? <Check /> : <ChevronRight />}
              </button>
            ))}
          {modal === 'diff' && baseline && (
            <>
              <p>
                {root.name} · {stamp(baseline.time)} → open report ({stamp(r.time)})
              </p>
              <h3>
                Readiness · {metrics(baseline).score}% → {metrics(summary).score}%
              </h3>
              {baseline.kind !== r.kind && (
                <p>Scan sources differ. Some checks may be unavailable.</p>
              )}
              {differences.length === 0 && <p>No differences in check results.</p>}
              {differences.map(({ before, after }) => (
                <div key={(after || before)!.id} className="difference">
                  <h3>{(after || before)!.title}</h3>
                  {[before, after].map((c, i) => (
                    <p key={i}>
                      {i ? 'Open' : 'Selected'} ·{' '}
                      {c ? c.status + ' · ' + (c.missing ? c.detail : c.summary) : 'Absent'}
                    </p>
                  ))}
                </div>
              ))}
            </>
          )}
          {modal === 'clear' && (
            <>
              <p>This removes saved reports from this browser. Your current report stays open.</p>
              <button
                className="btn wide"
                onClick={() => {
                  setHistory([])
                  setBaseline(undefined)
                  close()
                }}
              >
                Clear history
              </button>
            </>
          )}
          {typeof modal === 'object' && (
            <>
              <div className="finding">
                <Mark c={modal} />
                <strong>{modal.summary}</strong>
                <Badge status={modal.status} />
              </div>
              <h3>Evidence</h3>
              <code>{modal.source}</code>
              <p>{modal.detail}</p>
              {modal.fix && modal.status !== 'Skipped' && (
                <>
                  <h3>Suggested fix</h3>
                  <p>{modal.fix}</p>
                  {blank(modal)}
                  {modal.command && <Code value={modal.command} copy={copy} />}
                </>
              )}
              {modal.status === 'Skipped' ? (
                <button className="btn wide" onClick={() => open('project')}>
                  Run machine checks
                </button>
              ) : (
                <button className="btn wide" onClick={() => go('Fix plan')}>
                  View fix plan <ArrowRight />
                </button>
              )}
            </>
          )}
          {toastEl}
        </Dialog>
      )}
      {!modal && toastEl}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
