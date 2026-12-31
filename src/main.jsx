import React, { useMemo, useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './style.css'
import {
  LayoutDashboard,
  Truck,
  ChartNoAxesCombined,
  MessageSquareText,
  Moon,
  Sun,
  Bell,
  ChevronDown,
  MapPin,
  CalendarDays,
  Sparkles,
  Share2,
  RotateCcw,
  Download,
  Info,
  Printer,
  Check,
  AlertCircle,
  Copy,
} from 'lucide-react'
import { initial, makeWards, evaluate, optimize as recommend, changes, shifts, today } from './model.mjs'
import { session, useSession, startDay } from './session'
import { WardMap } from './Map'
import { Dialog, Priority, dateText, timeText, money, tons, Select, wardOptions } from './ui'
import { Metrics, DemandChart, Costs, MoreCharts, useHistory } from './Charts'
import { Directory, Allocation, Comparison, WardDetail, Reports } from './Planner'
const sections = [
  ['overview', 'Overview', LayoutDashboard],
  ['allocation', 'Allocation', Truck],
  ['analytics', 'Analytics', ChartNoAxesCombined],
  ['reports', 'Field reports', MessageSquareText],
]
const titles = {
  overview: 'Collection overview',
  ward: 'Ward',
  allocation: 'Fleet allocation',
  analytics: 'Collection analytics',
  reports: 'Field reports',
  wards: 'Ward directory',
}
const urlFor = (page, id, date, share = false) => {
  const p = new URLSearchParams()
  if (share || location.hash.includes('session=')) p.set('session', session)
  p.set('page', page)
  if (page === 'ward' || page === 'reports' || page === 'allocation') p.set('ward', id)
  if (share || date !== today() || p.has('session')) p.set('date', date)
  return '#' + p
}
function route() {
  const p = new URLSearchParams(location.hash.slice(1))
  const ward = +p.get('ward')
  return {
    page: Object.hasOwn(titles, p.get('page')) ? p.get('page') : 'overview',
    id: ward >= 1 && ward <= 60 && Number.isInteger(ward) ? ward : 24,
  }
}
function download(stats, current, date) {
  const header = [
    'Ward',
    'Simulated area',
    'Demand (t)',
    'Carry in (t)',
    'Extra reports included (t)',
    'Current capacity (t)',
    'Proposed capacity (t)',
    'Current backlog (t)',
    'Proposed backlog (t)',
    'Crew',
    'Current trips',
    'Proposed trips',
    'Trip km',
    'Disposal',
    'Fuel (L)',
    'Current INR',
    'Proposed INR',
  ]
  const schedule = (w) => w.trips.map((r) => r.t.id + ' ' + shifts[r.shift]).join(' / ')
  const rows = stats.rows.map((w, i) => [
    w.id,
    w.name,
    w.demand,
    w.opening,
    w.extra,
    current.rows[i].capacity,
    w.capacity,
    current.rows[i].backlog,
    w.backlog,
    w.crew,
    schedule(current.rows[i]),
    schedule(w),
    w.km,
    w.dump,
    round(w.litres),
    Math.round(current.rows[i].total),
    Math.round(w.total),
  ])
  const a = document.createElement('a')
  a.download = 'Wardwise-simulation-' + date + '.csv'
  a.href = URL.createObjectURL(
    new Blob(['\ufeff' + [header, ...rows].map((r) => r.map((v) => '"' + v + '"').join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  )
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
function App() {
  const [date, setDate] = useState(startDay),
    [page, setPage] = useState(route().page),
    [selected, setSelected] = useState(route().id)
  const [dark, setDark] = useState(localStorage.getItem('theme') === 'dark'),
    [mode, setMode] = useState(0)
  const [menu, setMenu] = useState(false),
    [modal, show] = useState(''),
    [toast, note] = useState(''),
    [copied, setCopied] = useState(false)
  const timer = useRef(),
    profile = useRef()
  function notify(text) {
    note(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => note(''), 4200)
  }
  const [state, update, sync] = useSession(date, notify)
  const { current: before, draft, reports, budget } = state
  const wards = useMemo(() => makeWards(date, reports), [date, reports])
  const stats = useMemo(() => evaluate(wards, draft), [wards, draft])
  const current = useMemo(() => evaluate(wards, before), [wards, before])
  const changed = changes(before, draft).length > 0 || before.shifts !== draft.shifts
  const history = useHistory(date, stats)
  const w = stats.rows[selected - 1],
    alerts = reports.filter((r) => !r.closed)
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])
  useEffect(() => {
    const pop = () => {
      const p = new URLSearchParams(location.hash.slice(1))
      setPage(route().page)
      setSelected(route().id)
      if (/^20\d\d-\d\d-\d\d$/.test(p.get('date')) && Number.isFinite(Date.parse(p.get('date'))))
        setDate(p.get('date'))
      else setDate(today())
      show('')
      window.scrollTo(0, 0)
    }
    const close = (e) => {
      if (!profile.current?.contains(e.target)) setMenu(false)
    }
    window.addEventListener('popstate', pop)
    document.addEventListener('pointerdown', close)
    return () => {
      window.removeEventListener('popstate', pop)
      document.removeEventListener('pointerdown', close)
    }
  }, [])
  function go(next, id = selected) {
    setPage(next)
    setSelected(id)
    show('')
    setMenu(false)
    window.history.pushState(null, '', urlFor(next, id, date))
    window.scrollTo(0, 0)
  }
  function pick(id) {
    setSelected(id)
    window.history.replaceState(null, '', urlFor(page, id, date))
    if (page === 'allocation')
      document.querySelector('#assignment')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }
  function chooseDay(day) {
    if (!day || day < '2025-01-01' || day > '2099-12-31') return
    setDate(day)
    window.history.replaceState(null, '', urlFor(page, selected, day))
  }
  const open = (id) => go('ward', id),
    allocate = (id) => go('allocation', id)
  const setDraft = (plan) => update((v) => ({ ...v, draft: plan }))
  function optimize(focus = 0) {
    const plan = recommend(wards, draft, budget, mode, focus)
    setDraft(plan)
    const count = changes(draft, plan).length
    go('allocation', focus || stats.priority[0]?.id || selected)
    notify(
      count
        ? count + (count === 1 ? ' trip change' : ' trip changes') + ' suggested. Review before dispatch.'
        : 'No better move found within these settings.',
    )
  }
  const reset = () => {
    setDraft(before)
    notify('Draft discarded. Current assignments restored.')
  }
  const share = () => {
    show('share')
    setCopied(false)
    setMenu(false)
  }
  const shareUrl = location.origin + location.pathname + urlFor('reports', selected, date, true)
  const info = () => {
    show('info')
    setMenu(false)
  }
  const app = {
    state,
    stats,
    current,
    history,
    selected,
    pick,
    go,
    open,
    allocate,
    mode,
    setMode,
    update,
    notify,
    changed,
    setDraft,
    optimize,
    reset,
    apply: () => show('dispatch'),
    share,
    info,
  }
  const datePicker = (
    <label className="control date">
      <CalendarDays size={17} />
      {dateText(date)}
      <ChevronDown size={16} />
      <input
        aria-label="Planning date"
        type="date"
        min="2025-01-01"
        max="2099-12-31"
        value={date}
        onChange={(e) => chooseDay(e.target.value)}
        onClick={(e) => {
          try {
            e.target.showPicker()
          } catch {}
        }}
      />
    </label>
  )
  const exportBtn = (
    <button className="btn" onClick={() => show('export')}>
      <Download />
      Export
    </button>
  )
  return (
    <>
      <header>
        <div className="shell headerInner">
          <button className="brand" onClick={() => go('overview')}>
            <img src="/mark.svg" alt="" />
            Wardwise
          </button>
          <nav>
            {sections.map(([path, label, Icon]) => (
              <button
                key={path}
                className={(page === 'ward' || page === 'wards' ? 'overview' : page) === path ? 'active' : ''}
                onClick={() => go(path)}
              >
                <Icon />
                {label}
                {path === 'reports' && alerts.length > 0 && <span className="unread">{alerts.length}</span>}
              </button>
            ))}
          </nav>
          <div className="headerTools">
            <button
              className="square"
              aria-label={dark ? 'Light theme' : 'Dark theme'}
              title={dark ? 'Light theme' : 'Dark theme'}
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button className="square bell" aria-label="Notifications" onClick={() => show('alerts')}>
              <Bell />
              {!!(alerts.length || stats.priority.length || stats.fuel > budget) && <i />}
            </button>
            <div className="profile" ref={profile}>
              <button
                className="avatar"
                aria-label="Planner menu"
                aria-expanded={menu}
                onClick={() => setMenu(!menu)}
              >
                <span>MP</span>
                <ChevronDown size={15} />
              </button>
              {menu && (
                <div className="menu">
                  <div className="twoLines">
                    <b>Municipal planner</b>
                    <small>Vizianagaram · {sync}</small>
                  </div>
                  <button onClick={share}>
                    <Share2 />
                    Share session
                  </button>
                  <button
                    onClick={() => {
                      show('export')
                      setMenu(false)
                    }}
                  >
                    <Download />
                    Export plan
                  </button>
                  <button onClick={info}>
                    <Info />
                    Data & methodology
                  </button>
                  <button
                    onClick={() => {
                      chooseDay('2026-12-31')
                      setMenu(false)
                    }}
                  >
                    <CalendarDays />
                    Demo date · 31 Dec 2026
                  </button>
                  <button
                    onClick={() => {
                      show('clear')
                      setMenu(false)
                    }}
                  >
                    <RotateCcw />
                    Reset simulation
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
      <main className="shell">
        {(page === 'ward' || page === 'wards') && (
          <div className="crumb">
            <button onClick={() => go('overview')}>Overview</button> /{' '}
            <button onClick={() => go('wards')}>All wards</button>
            {page === 'ward' && ' / Ward ' + selected}
          </div>
        )}
        <div className="topline">
          <div>
            <h1>{page === 'ward' ? 'Ward ' + selected : titles[page]}</h1>
            <div className="sub">
              <MapPin size={16} />
              {page === 'ward' ? w.name + ' · Vizianagaram' : 'Vizianagaram'}
              <i />
              {page === 'ward' ? 'Secretariat ward' : '60 wards'}
              {page === 'reports' && <> · {sync}</>}
            </div>
          </div>
          <div className="actions">
            {page === 'ward' ? (
              <Select
                label="Change ward"
                options={wardOptions(stats.rows)}
                value={selected}
                onChange={(v) => open(+v)}
              />
            ) : (
              datePicker
            )}
            {page === 'overview' || page === 'wards' ? (
              <button className="btn primary" disabled={sync === 'Loading'} onClick={() => optimize()}>
                <Sparkles />
                Optimize allocation
              </button>
            ) : page === 'reports' ? (
              <button className="btn primary" onClick={share}>
                <Share2 />
                Share session
              </button>
            ) : (
              exportBtn
            )}
          </div>
        </div>
        {sync === 'Offline' && (
          <div className="warning">
            <AlertCircle />
            Offline. Edits are saved here while reconnection is pending.
          </div>
        )}
        {changed && page !== 'allocation' && (
          <div className="draftBanner">
            <b>Proposed plan</b> · {changes(before, draft).length} trip{' '}
            {changes(before, draft).length === 1 ? 'change' : 'changes'}
            <button className="textBtn" onClick={() => allocate(selected)}>
              Review draft
            </button>
          </div>
        )}
        {sync === 'Loading' && <div className="wait">Opening session…</div>}
        <div className="stack" inert={sync === 'Loading'}>
          {['overview', 'allocation', 'analytics'].includes(page) && <Metrics history={history} />}
          {page === 'overview' && (
            <div className="overviewGrid">
              <WardMap rows={stats.rows} open={open} />
              <Priority stats={stats} open={open} all={() => go('wards')} />
            </div>
          )}
          {page === 'allocation' && <Allocation app={app} />}
          {page === 'ward' && <WardDetail app={app} />}
          {page === 'reports' && <Reports app={app} />}
          {page === 'wards' && <Directory app={app} />}
          {(page === 'overview' || page === 'analytics') && (
            <div className={page === 'overview' ? 'overviewGrid lower' : 'chartGrid'}>
              <DemandChart stats={stats} open={open} />
              <Costs stats={stats} budget={budget} />
              {page === 'analytics' && (
                <>
                  <MoreCharts stats={stats} history={history} open={open} />
                  <Comparison app={app} compact />
                </>
              )}
            </div>
          )}
        </div>
        <footer>
          <button onClick={info}>
            <Info size={15} />
            Synthetic data · Map sources & methodology
          </button>
          <span>
            Vizianagaram ·{' '}
            {state.sent ? 'Dispatched ' + timeText(state.sent) + ' IST' : 'Planning simulation'}
          </span>
        </footer>
      </main>
      {modal && (
        <Dialog
          title={
            {
              dispatch: 'Dispatch proposal?',
              info: 'Data & methodology',
              alerts: 'Notifications',
              clear: 'Reset this day?',
              share: 'Share this planning session',
              export: 'Export plan',
            }[modal]
          }
          close={() => show('')}
        >
          <div className="padded form dialogBody">
            {modal === 'dispatch' && (
              <>
                <p>
                  Replace the current simulated schedule for {dateText(date)} with {stats.trips.length} trips.
                  The worker view will show these assignments.
                </p>
                <p>
                  {tons(stats.backlog)} remaining · {money(stats.fuel)} fuel · {money(stats.total)} total
                </p>
                <button
                  className="btn primary"
                  disabled={!changed || stats.fuel > budget}
                  onClick={() => {
                    update((v) => ({ ...v, current: v.draft, sent: Date.now() }))
                    show('')
                    notify('Dispatched. The worker schedule is updated.')
                  }}
                >
                  <Check />
                  Confirm dispatch
                </button>
              </>
            )}
            {modal === 'clear' && (
              <>
                <p>
                  Restore the initial fleet, fuel budget and reports for {dateText(date)} in this session.
                  This also affects people using its shared link.
                </p>
                <button
                  className="btn danger"
                  onClick={() => {
                    update(initial)
                    show('')
                    notify('Demo restored')
                  }}
                >
                  Reset simulation
                </button>
              </>
            )}
            {modal === 'info' && (
              <>
                <b>Source and scope</b>
                <p>
                  Boundaries trace the 60 numbered Secretariat wards of the supplied Vizianagaram Municipal
                  Corporation Secretariat Wards Boundary Plan (2020). The city diagram enlarges the centre for
                  readability. Individual outlines retain the original proportions.
                </p>
                <p>
                  Locality assignments, background streets, depots, stops, costs and all quantities are
                  synthetic. Routes show the planned order of stops and are unsuitable for real navigation.
                </p>
                <b>Collection model</b>
                <p>
                  Daily demand includes field reports. Waste to collect adds carry-in. Backlog is the positive
                  difference between this total and assigned capacity. Near capacity begins at 82%. Heavy
                  loads above 100% are overloaded.
                </p>
                <p>
                  Each of 36 trucks carries 3, 5, 8 or 12 tons once per active shift, with a dedicated crew
                  and tool set. Costs include ₹94/L fuel, ₹480 per worker-shift (₹600 at night) and ₹4–11/km
                  maintenance. Cost per ton uses the projected collected load. Comparisons use the previous
                  simulated day.
                </p>
                <b>How redistribution works</b>
                <p>
                  The planner tests moves, swaps and reserve trips against the fuel budget. Priority considers
                  carry-in (40%), seven-day mean demand (30%), proximity (20%) and reported extra waste (10%).
                  The selected objective changes the trade-off between backlog, high volume and cost. This
                  heuristic can leave waste uncollected.
                </p>
              </>
            )}
            {modal === 'alerts' && (
              <>
                {!!alerts.length && (
                  <button className="btn" onClick={() => go('reports', alerts[0].ward)}>
                    {alerts.length} new field messages
                  </button>
                )}
                {stats.fuel > budget && (
                  <button className="btn negative" onClick={() => allocate(selected)}>
                    Fuel budget exceeded by {money(stats.fuel - budget)}
                  </button>
                )}
                {stats.priority.length ? (
                  <>
                    <p>
                      {stats.priority.length} wards need more capacity. {tons(stats.backlog)} remains
                      uncollected.
                    </p>
                    {stats.priority.map((r) => (
                      <button className="row" key={r.id} onClick={() => open(r.id)}>
                        <b>
                          Ward {r.id} · {r.name}
                        </b>
                        <span className="negative">{tons(r.backlog)}</span>
                      </button>
                    ))}
                  </>
                ) : (
                  <p>All wards are covered.</p>
                )}
              </>
            )}
            {modal === 'export' && (
              <>
                <p>Export {dateText(date)} with current and proposed figures for all 60 wards.</p>
                <button
                  className="btn primary"
                  onClick={() => {
                    download(stats, current, date)
                    show('')
                  }}
                >
                  <Download />
                  Download CSV
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    show('')
                    setTimeout(() => window.print(), 150)
                  }}
                >
                  <Printer />
                  Print or save PDF
                </button>
              </>
            )}
            {modal === 'share' && (
              <>
                <p>
                  Anyone with this link can edit this simulation. Open it on a worker’s device to send
                  reports. Updates sync about every six seconds.
                </p>
                <input
                  readOnly
                  aria-label="Session link"
                  value={shareUrl}
                  onFocus={(e) => e.target.select()}
                />
                <button
                  className="btn primary"
                  disabled={sync !== 'Synced'}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(shareUrl)
                      setCopied(true)
                    } catch {
                      document.querySelector('[aria-label="Session link"]').select()
                    }
                  }}
                >
                  <Copy />
                  {copied ? 'Link copied' : 'Copy link'}
                </button>
              </>
            )}
          </div>
        </Dialog>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      <div className="print">
        <h1>Wardwise · Vizianagaram</h1>
        <p>Collection plan · {dateText(date)} · Synthetic simulation</p>
        <Comparison app={app} />
        <p>
          Budget {money(budget)} · Demand {tons(stats.demand)} · Carry-in {tons(stats.opening)}
        </p>
        <table>
          <thead>
            <tr>
              <th>Ward</th>
              <th>Demand</th>
              <th>Capacity</th>
              <th>Backlog</th>
              <th>Proposed assignments</th>
              <th>Cost</th>
            </tr>
          </thead>
          <tbody>
            {stats.rows.map((r) => (
              <tr key={r.id}>
                <td>
                  {r.id} · {r.name}
                </td>
                <td>{r.demand}</td>
                <td>{r.capacity}</td>
                <td>{r.backlog}</td>
                <td>{r.trips.map((t) => t.t.id + ' ' + shifts[t.shift]).join(', ')}</td>
                <td>{money(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
