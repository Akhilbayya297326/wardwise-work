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
  Undo2,
  CircleHelp,
  Copy,
  Eye,
  EyeOff,
} from 'lucide-react'
import {
  initial,
  makeWards,
  optimize as recommend,
  comparePlans,
  dispatchPlan,
  changes,
  shifts,
  today,
  round,
} from './model.mjs'
import { planCsv } from './export.mjs'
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
function download({ a:baseline, b:alternative, labels, distinct }, date) {
  const a = document.createElement('a')
  a.download = 'Wardwise-simulation-' + date + '.csv'
  a.href = URL.createObjectURL(
    new Blob([planCsv(alternative, baseline, labels, distinct)], {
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
  const [planTab, setPlanTab] = useState(1)
  const [view, setView] = useState('Current')
  const [suggest, setSuggest] = useState(false)
  const [undo, setUndo] = useState(null)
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
  const comparison = useMemo(() => comparePlans(wards, state, mode, suggest), [wards, state, mode, suggest])
  const { kind, labels, distinct } = comparison
  const changed = kind === 'draft'
  const current = kind === 'history' ? comparison.b : comparison.a
  const stats = changed ? comparison.b : current
  const comparing =
    distinct &&
    ['overview', 'analytics', 'wards', 'ward'].includes(page) &&
    (changed || page === 'analytics' || view !== 'Current')
  const activeView = comparing && labels.includes(view) ? view : 'Current'
  const preview = activeView === 'Current' ? current : activeView === 'Previous' ? comparison.a : comparison.b
  const history = useHistory(date, preview)
  const canUndo = undo && undo.date === date && JSON.stringify(draft) === undo.after
  function undoEdit() {
    if (!canUndo) return
    update((v) => ({ ...v, draft: undo.before }))
    setUndo(null)
    setView(changes(before, undo.before).length ? 'Proposed' : 'Current')
    notify('Last plan change undone.')
  }
  const snapshot = useRef()
  useEffect(() => {
    if (modal === 'dispatch' && snapshot.current !== state) {
      show('')
      notify('The shared plan changed. Review it before dispatching.')
    }
  }, [state, modal])
  useEffect(() => {
    setUndo(null)
    setView('Current')
    setSuggest(false)
  }, [date])
  useEffect(() => {
    setSuggest(false)
    setView('Current')
  }, [state.sent])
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
  function go(next, id = selected, tab = 0) {
    if (next === 'allocation') {
      setPlanTab(tab)
      setView(changed ? 'Proposed' : 'Current')
    }
    if (next === 'reports') setView('Current')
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
    if (page === 'allocation') {
      setPlanTab(0)
      requestAnimationFrame(() =>
        document.querySelector('#assignment')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }),
      )
    }
  }
  function chooseDay(day) {
    if (!day || day < '2025-01-01' || day > '2099-12-31') return
    setDate(day)
    window.history.replaceState(null, '', urlFor(page, selected, day))
  }
  const open = (id) => go('ward', id),
    allocate = (id) => {
      go('allocation', id)
      if (page === 'ward')
        requestAnimationFrame(() => document.querySelector('#assignment')?.scrollIntoView({ block: 'start' }))
    }
  const setDraft = (plan) => {
    if (JSON.stringify(plan) === JSON.stringify(draft)) return
    setUndo({ before: draft, after: JSON.stringify(plan), date })
    setView('Proposed')
    update((v) => ({ ...v, draft: plan }))
  }
  function optimize(focus = 0, nextMode = mode) {
    if (nextMode !== mode) setMode(nextMode)
    if (nextMode === 3 && stats.fuel > budget) {
      go('allocation', focus || selected, 1)
      notify('Existing trips exceed the fuel limit. Choose a priority that allows reassignment.')
      return
    }
    const plan = recommend(wards, draft, budget, nextMode, focus, before)
    const count = changes(draft, plan).length
    go('allocation', focus || stats.priority[0]?.id || selected, 1)
    setDraft(plan)
    if (window.matchMedia('(max-width:900px)').matches)
      requestAnimationFrame(() =>
        document.querySelector('.allocationWork')?.scrollIntoView({ block: 'start' }),
      )
    notify(
      count
        ? count + (count === 1 ? ' trip change' : ' trip changes') + ' suggested. Review before dispatch.'
        : 'No better move found within these settings.',
    )
  }
  const reset = () => {
    setSuggest(false)
    setDraft(before)
    setView('Current')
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
    comparison,
    suggest,
    viewComparison: (page) => {
      setView(distinct ? labels[1] : 'Current')
      go(page)
    },
    toggleSuggestion: () => {
      const next = !suggest
      setSuggest(next)
      setView(next ? 'Proposed' : 'Current')
    },
    useSuggestion: () => {
      if (kind !== 'suggestion') return
      if (page !== 'allocation') go('allocation', selected, 1)
      setDraft(comparison.right)
      notify('Proposal copied to draft. Review it before dispatch.')
    },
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
    setMode: (next) => {
      setMode(next)
      setSuggest(true)
    },
    changeBudget: (budget) => {
      setSuggest(true)
      update((v) => ({ ...v, budget }))
    },
    update,
    notify,
    changed,
    setDraft,
    optimize,
    reset,
    sync,
    planTab,
    showCurrent: () => setView('Current'),
    switchTab: (tab) => {
      setPlanTab(tab)
      requestAnimationFrame(() =>
        document.querySelector('.allocationWork')?.scrollIntoView({ block: 'start' }),
      )
    },
    apply: () => {
      snapshot.current = state
      show('dispatch')
    },
    share,
    info,
  }
  const previewApp = { ...app, stats: preview }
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
                aria-current={page === path ? 'page' : undefined}
                onClick={() => go(path, selected, path === 'allocation' ? 1 : 0)}
              >
                <Icon />
                {label}
                {path === 'reports' && alerts.length > 0 && <span className="unread">{alerts.length}</span>}
              </button>
            ))}
          </nav>
          <div className="headerTools">
            <button
              className="square guideButton"
              title="How to use Wardwise"
              aria-label="Quick guide"
              onClick={() => show('guide')}
            >
              <CircleHelp />
            </button>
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
                  <button
                    className="menuGuide"
                    onClick={() => {
                      show('guide')
                      setMenu(false)
                    }}
                  >
                    <CircleHelp />
                    Quick guide
                  </button>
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
              {page === 'reports' ? (
                <> · {sync}</>
              ) : page === 'ward' ? (
                <> · {dateText(date)}</>
              ) : (
                <>
                  <i />
                  <button className="demoInfo" onClick={info}>
                    Simulation
                  </button>
                </>
              )}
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
            {(page === 'overview' || page === 'wards') && changed ? (
              <button className="btn primary" onClick={() => go('allocation', selected, 1)}>
                <Truck />
                Review draft
              </button>
            ) : page === 'overview' || page === 'wards' ? (
              <>
                <button
                  className="btn light"
                  aria-pressed={suggest}
                  disabled={sync === 'Loading'}
                  onClick={app.toggleSuggestion}
                >
                  {suggest ? <EyeOff /> : <Eye />}
                  {suggest ? 'Hide proposed solution' : 'Show proposed solution'}
                </button>
                <button className="btn primary" disabled={sync === 'Loading'} onClick={() => optimize()}>
                  <Sparkles />
                  Optimize allocation
                </button>
              </>
            ) : page === 'analytics' && !changed ? (
              <>
                <button
                  className="btn light"
                  aria-pressed={suggest}
                  disabled={sync === 'Loading'}
                  onClick={app.toggleSuggestion}
                >
                  {suggest ? <EyeOff /> : <Eye />}
                  {suggest ? 'Hide proposed solution' : 'Show proposed solution'}
                </button>
                {exportBtn}
              </>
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
        {comparing && (
          <div className="planSwitch">
            <div className="segmented">
              {labels.map((label) => (
                <button key={label} aria-pressed={activeView === label} onClick={() => setView(label)}>
                  {label}
                </button>
              ))}
            </div>
            <span>
              {activeView === 'Previous'
                ? 'Previous schedule with the same day’s demand.'
                : activeView === 'Current'
                  ? 'Showing the current worker assignments.'
                  : changed
                    ? 'Draft preview. Workers still see the current plan.'
                    : 'Automatic proposal. Workers still see the current plan.'}
            </span>
            {page === 'analytics' ? (
              <button
                className="textBtn"
                onClick={() => document.querySelector('#comparison')?.scrollIntoView({ block: 'start' })}
              >
                Compare plans
              </button>
            ) : (
              <button className="textBtn" onClick={() => go('allocation', selected, 1)}>
                Compare plans
              </button>
            )}
          </div>
        )}
        {page === 'allocation' && (
          <div className="planState">
            <span>
              <i className={'syncDot sync' + sync} />
              {changed ? 'Draft' : 'Current plan'} · {sync === 'Synced' ? 'Saved' : sync}
            </span>
            {canUndo && (
              <button className="textBtn" onClick={undoEdit}>
                <Undo2 size={16} />
                Undo last change
              </button>
            )}
          </div>
        )}
        {sync === 'Loading' && <div className="wait">Opening session…</div>}
        <div className="stack" inert={sync === 'Loading'}>
          {['overview', 'analytics'].includes(page) && (
            <Metrics
              history={history}
              comparison={page === 'analytics' && distinct ? comparison : null}
              active={activeView}
            />
          )}
          {page === 'overview' && (
            <div className="overviewGrid">
              <WardMap rows={preview.rows} open={open} />
              <Priority stats={preview} open={open} all={() => go('wards')} />
            </div>
          )}
          {page === 'allocation' && <Allocation app={app} />}
          {page === 'ward' && <WardDetail app={previewApp} />}
          {page === 'reports' && <Reports app={app} />}
          {page === 'wards' && <Directory app={previewApp} />}
          {(page === 'overview' || page === 'analytics') && (
            <div className={page === 'overview' ? 'overviewGrid lower' : 'chartGrid'}>
              <DemandChart stats={preview} open={open} />
              <Costs stats={preview} budget={budget} />
              {page === 'analytics' && (
                <>
                  <MoreCharts stats={preview} history={history} open={open} />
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
              guide: 'Quick guide',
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
            {modal === 'guide' && (
              <>
                <p>
                  Plan one day of waste collection across 60 Vizianagaram wards. The trucks and reports are
                  simulated.
                </p>
                <div className="guideItem">
                  <MapPin />
                  <div>
                    <b>Find a shortage</b>
                    <p>
                      Red wards have more waste than their assigned trucks can carry. Select a ward to see its
                      crew, equipment and collection route.
                    </p>
                  </div>
                </div>
                <div className="guideItem">
                  <Truck />
                  <div>
                    <b>Try a change</b>
                    <p>
                      Assign a reserve truck or redirect a trip. Optimize allocation searches the whole fleet
                      using the selected shifts and fuel limit.
                    </p>
                  </div>
                </div>
                <div className="guideItem">
                  <Check />
                  <div>
                    <b>Compare and dispatch</b>
                    <p>
                      Switch between current and proposed on the map. Check the backlog and cost changes, then
                      dispatch to update the worker schedule.
                    </p>
                  </div>
                </div>
                <div className="guideItem">
                  <MessageSquareText />
                  <div>
                    <b>Try a field report</b>
                    <p>
                      Use Share session in Field reports to connect a second device. A report adds demand to
                      both plans, so you can test a reroute.
                    </p>
                  </div>
                </div>
                <button className="btn primary" onClick={() => go('ward', stats.priority[0]?.id || selected)}>
                  Open {stats.priority.length ? 'highest priority ward' : 'ward details'}
                </button>
              </>
            )}
            {modal === 'dispatch' && (
              <>
                <p>
                  Replace the current simulated schedule for {dateText(date)} with {stats.trips.length} trips.
                  The worker view will show these assignments.
                </p>
                {stats.backlog > current.backlog && (
                  <p className="negative">
                    This plan leaves {tons(round(stats.backlog - current.backlog))} more uncollected than the
                    current schedule.
                  </p>
                )}
                {stats.rows.some((r) => !r.capacity) && (
                  <p className="negative">
                    {stats.rows.filter((r) => !r.capacity).length} wards have no truck assigned.
                  </p>
                )}
                <p>
                  {tons(stats.backlog)} remaining · {money(stats.fuel)} fuel · {money(stats.total)} total
                </p>
                <button
                  className="btn primary"
                  disabled={
                    !changed ||
                    !stats.trips.length ||
                    stats.fuel > budget ||
                    sync !== 'Synced' ||
                    snapshot.current !== state
                  }
                  onClick={() => {
                    setUndo(null)
                    update((v) => dispatchPlan(v))
                    show('')
                    notify('Dispatch recorded. Check the save status before leaving.')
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
                    setUndo(null)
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
                  maintenance. Cost per ton uses the projected collected load. The sparklines show 14 days of
                  simulated activity.
                </p>
                <b>How redistribution works</b>
                <p>
                  The planner compares the draft, the current plan and a fresh schedule. It tests moves, swaps
                  and reserve trips against the fuel budget. Priority considers carry-in (40%), seven-day mean
                  demand (30%), proximity (20%) and reported extra waste (10%). The selected objective changes
                  the trade-off between backlog, high volume and cost. Use reserves only keeps all assigned
                  trips. Balance cost and coverage may leave small loads uncollected to avoid expensive trips.
                  These estimates are suggestions, and a fuel limit can leave some wards unserved.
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
                <p>
                  Export {dateText(date)} with {distinct ? labels.join(' and ') : 'current'} figures for all
                  60 wards. {kind === 'suggestion' && 'The proposal is an automatic preview.'}
                </p>
                <button
                  className="btn primary"
                  onClick={() => {
                    download(comparison, date)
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
        <Comparison app={app} print />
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
              <th>{distinct ? labels[1] : 'Current'} assignments</th>
              <th>Cost</th>
            </tr>
          </thead>
          <tbody>
            {comparison.b.rows.map((r) => (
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
