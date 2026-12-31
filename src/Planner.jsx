import React, { useState } from 'react'
import {
  Sparkles,
  ChevronDown,
  ArrowDownUp,
  RotateCcw,
  Check,
  Info,
  Trash2,
  Truck,
  Plus,
  Route,
  MapPin,
  MessageSquareText,
  ListFilter,
  ChevronRight,
  TriangleAlert,
  Send,
  Eye,
  EyeOff,
} from 'lucide-react'
import {
  assign,
  shifts,
  hours,
  N,
  slots,
  shiftOf,
  truckAt,
  statusNames,
  objectives,
  round,
  tripOptions,
  fuelRate,
} from './model.mjs'
import { Select, options, wardOptions, money, tons, Status, Filter, Facts, timeText, shiftLabel } from './ui'
import { Shape, match } from './Map'
import { Trend } from './Charts'

export function Directory({ app, allocation = false }) {
  const { stats, open, pick, selected } = app
  const [q, setQ] = useState(''),
    [filter, setFilter] = useState(0)
  const [sort, setSort] = useState(0)
  const list = stats.rows
    .filter((w) => match(w, q) && (filter === 0 || w.status === filter - 1))
    .sort((a, b) => [a.id - b.id, b.backlog - a.backlog, b.need - a.need, b.capacity - a.capacity][sort])

  return (
    <section className="panel directory">
      <div className="panelHead">
        <h2>
          {allocation ? 'Truck assignments' : 'All wards'} <span className="count">{list.length}</span>
        </h2>
        <div className="actions">
          <Filter value={q} set={setQ} />
          <Select
            label="Sort wards"
            icon={<ArrowDownUp size={16} />}
            value={sort}
            onChange={(v) => setSort(+v)}
            options={options(['Ward number', 'Largest backlog', 'Most to collect', 'Highest capacity'])}
          />
          <Select
            label="Ward status"
            icon={<ListFilter size={16} />}
            options={options(['All statuses', ...statusNames])}
            value={filter}
            onChange={(v) => setFilter(+v)}
          />
        </div>
      </div>
      <div className="scrollTable">
        <table>
          <thead>
            <tr>
              {['Ward', 'To collect', 'Capacity', 'Backlog', 'Trips', 'Status', ''].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((w) => (
              <tr
                className={allocation && w.id === selected ? 'chosen' : ''}
                key={w.id}
                onClick={() => (allocation ? pick(w.id) : open(w.id))}
              >
                <td>
                  <button className="twoLines">
                    <b>Ward {w.id}</b>
                    <small>{w.name}</small>
                  </button>
                </td>
                <td>{tons(w.need)}</td>
                <td>{tons(w.capacity)}</td>
                <td className={w.backlog ? 'negative' : ''}>{tons(w.backlog)}</td>
                <td>{w.trips.length}</td>
                <td>
                  <Status row={w} />
                </td>
                <td>
                  <ChevronRight size={16} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && (
          <div className="empty">
            No matching wards.{' '}
            <button
              className="textBtn"
              onClick={() => {
                setQ('')
                setFilter(0)
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
export function Comparison({ app, compact = false, print = false }) {
  const [expanded, setExpanded] = useState(false)
  const { state, changed, apply, reset } = app
  const { kind, labels, distinct, a: current, b: stats, moves: moved } = app.comparison
  const suggested = kind === 'suggestion'
  const historical = kind === 'history'
  const badge = {
    suggestion: 'Auto proposal',
    draft: 'Draft',
    history: 'Last dispatch',
    same: 'Current plan',
    locked: 'Over budget',
  }[kind]
  const metrics = [
    ['Backlog', (v) => v.backlog, tons],
    ['Overloaded wards', (v) => v.priority.length],
    ['Coverage', (v) => round(v.coverage), (v) => v + '%', 1],
    ['Collection capacity', (v) => v.capacity, tons, 1],
    ['Truck trips', (v) => v.trips.length],
    ['Crew on duty', (v) => v.crew],
    ['Fleet utilization', (v) => round(v.util), (v) => v + '%', 1],
    ['Fuel estimate', (v) => round(v.litres), (v) => v + ' L'],
    ['Fuel spend', (v) => Math.round(v.fuel), money],
    ['Total cost', (v) => Math.round(v.total), money],
    ['Cost per ton', (v) => (v.unit == null ? null : Math.round(v.unit)), money],
    ['Wasted capacity', (v) => v.wasted, tons],
    ['Idle resource cost', (v) => v.wasteCost, money],
  ]
  const deltaT = round(current.backlog - stats.backlog),
    deltaCost = Math.round(stats.total) - Math.round(current.total),
    deltaWaste = round(current.wasted - stats.wasted)
  const viewAll = expanded || print
  const improved = stats.rows.filter((w, i) => w.backlog < current.rows[i].backlog).length
  const worse = stats.rows.filter((w, i) => w.backlog > current.rows[i].backlog).length
  const blocked = stats.fuel > state.budget || !stats.trips.length
  return (
    <section className="panel comparison" id={print ? undefined : 'comparison'}>
      <div className="panelHead">
        <h2>Plan comparison</h2>
        <span className={'badge ' + (changed || suggested ? 's0' : 's1')}>{badge}</span>
      </div>
      {!print && distinct && (
        <div className="impact" aria-live="polite">
          <div className={'impactHeadline' + (deltaT < 0 ? ' negative' : '')}>
            {deltaT > 0
              ? tons(deltaT) + ' less backlog'
              : deltaT < 0
                ? tons(-deltaT) + ' more backlog'
                : 'Backlog unchanged'}
          </div>
          <p>
            {deltaCost === 0
              ? 'Same operating cost'
              : money(Math.abs(deltaCost)) + (deltaCost > 0 ? ' more in operating costs' : ' saved in operating costs')}
            {deltaWaste > 0 ? ' · ' + tons(deltaWaste) + ' less wasted capacity' : ''} · {moved.length} trip{' '}
            {moved.length === 1 ? 'change' : 'changes'}
          </p>
          {suggested && (
            <p className="proposalNote">
              {objectives[app.mode]} · Preview only. The roster stays unchanged until dispatch.
            </p>
          )}
          {historical && (
            <p className="proposalNote">
              Both schedules use the same demand, including the latest field reports.
            </p>
          )}
          <div className="loadViz">
            {[
              [current, labels[0]],
              [stats, labels[1]],
            ].map(([plan, label]) => (
              <div key={label}>
                <span>{label}</span>
                <div>
                  <i style={{ width: plan.coverage + '%' }} />
                </div>
                <b>{round(plan.coverage)}% covered</b>
              </div>
            ))}
          </div>
          {worse > 0 && (
            <p className="negative">
              {worse} {worse === 1 ? 'ward has' : 'wards have'} more waste left. {improved} improved.
            </p>
          )}
        </div>
      )}
      {!distinct && (
        <div className="impact">
          <b>
            {!changed && !app.suggest && !historical
              ? 'Showing current plan'
              : kind === 'locked'
                ? 'Existing trips exceed the fuel limit'
                : 'No alternative found with these settings'}
          </b>
          <p>
            {!changed && !app.suggest && !historical
              ? 'Click Show proposed solution to preview optimization, or click Optimize allocation to update the draft.'
              : kind === 'locked'
                ? 'Raise the limit or allow reassignment to see a proposal.'
                : 'Adjust the fuel limit, choose another priority or assign a truck manually.'}
          </p>
        </div>
      )}
      <div className="scrollTable">
        <table>
          <thead>
            <tr>
              <th>Metric</th>
              <th>{labels[0]}</th>
              {distinct && (
                <>
                  <th>{labels[1]}</th>
                  <th>Change</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {metrics
              .filter((m, i) => viewAll || [0, 1, 2, 8, 9, 10, 11].includes(i))
              .map(([name, get, fmt = (n) => n, better = -1]) => {
                const a = get(current),
                  b = get(stats),
                  delta = a == null || b == null ? 0 : round(b - a)
                return (
                  <tr key={name}>
                    <td>{name}</td>
                    <td>{fmt(a)}</td>
                    {distinct && (
                      <>
                        <td>
                          <b>{fmt(b)}</b>
                        </td>
                        <td className={delta ? (delta * better > 0 ? 'positive' : 'negative') : ''}>
                          {delta
                            ? (delta > 0 ? '+' : '−') +
                              (name === 'Coverage' || name === 'Fleet utilization'
                                ? Math.abs(delta) + ' pp'
                                : fmt(Math.abs(delta)))
                            : '—'}
                        </td>
                      </>
                    )}
                  </tr>
                )
              })}
          </tbody>
        </table>
      </div>
      {!print && (
        <button className="detailsBtn" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Fewer metrics' : 'Show all metrics'}
          <ChevronDown size={16} />
        </button>
      )}
      {blocked && kind !== 'locked' && (
        <div className="warning">
          <TriangleAlert size={17} />
          {!stats.trips.length
            ? 'Assign at least one trip before dispatch.'
            : 'Fuel exceeds the limit by ' +
              money(Math.ceil(stats.fuel - state.budget)) +
              '. Optimize again or change the budget.'}
        </div>
      )}
      {!print && !compact && changed && (
        <div className="padded actions">
          <button className="btn" onClick={reset}>
            <RotateCcw />
            Discard draft
          </button>
          <button className="btn primary" disabled={blocked || app.sync !== 'Synced'} onClick={apply}>
            <Check />
            Dispatch plan
          </button>
        </div>
      )}
      {!print && suggested && (
        <div className="padded actions">
          <button
            className="btn primary block"
            disabled={app.sync === 'Loading' || blocked}
            onClick={app.useSuggestion}
          >
            <Sparkles />
            Use as draft
          </button>
        </div>
      )}
      {!print && !changed && (
        <div className="padded actions">
          <button
            className="btn light block"
            aria-pressed={app.suggest}
            disabled={app.sync === 'Loading'}
            onClick={app.toggleSuggestion}
          >
            {app.suggest ? <EyeOff /> : <Eye />}
            {app.suggest
              ? state.previous
                ? 'Hide proposed solution (view last dispatch)'
                : 'Hide proposed solution'
              : 'Show proposed solution'}
          </button>
        </div>
      )}
      {compact && !suggested && (
        <div className="padded actions">
          <button className="btn light block" onClick={() => app.allocate(app.selected)}>
            Review allocation
          </button>
        </div>
      )}
      {moved.length > 0 && (
        <details className="moves">
          <summary>
            Review {moved.length} changed {moved.length === 1 ? 'trip' : 'trips'}
          </summary>
          {moved.map((m) => (
            <div className="row" key={m.s}>
              <span>
                {truckAt(m.s).id} · {shifts[shiftOf(m.s)]}
              </span>
              <b>
                {m.from ? 'Ward ' + m.from : 'Reserve'} to {m.to ? 'Ward ' + m.to : 'reserve'}
              </b>
            </div>
          ))}
        </details>
      )}
    </section>
  )
}
export function Controls({ app }) {
  const { state, stats, mode, setMode, optimize, setDraft, info } = app
  return (
    <section className="panel settingsPanel">
      <div className="field">
        Active shifts
        <Select
          label="Active shifts"
          value={state.draft.shifts - 1}
          options={options(shiftLabel)}
          onChange={(v) => setDraft({ ...state.draft, shifts: +v + 1 })}
        />
        <small>
          {state.draft.shifts * N - stats.trips.length} of {state.draft.shifts * N} trips available
        </small>
      </div>
      <div className="field">
        <div className="row">
          Planning priority
          <button className="helpIcon" aria-label="How optimization works" onClick={info}>
            <Info size={16} />
          </button>
        </div>
        <Select label="Priority" value={mode} options={options(objectives)} onChange={(v) => setMode(+v)} />
        <small>
          {
            [
              'Reduce waste left citywide',
              'Prioritize large loads',
              'Cut operational cost and wasted truck capacity',
              'Keep all assigned trips',
            ][mode]
          }
        </small>
      </div>
      <label className="field budgetSlider">
        <span className="row">
          Fuel limit <b>{money(state.budget)}</b>
        </span>
        <input
          type="range"
          min="10000"
          max="50000"
          step="500"
          value={state.budget}
          aria-label="Daily fuel budget"
          aria-valuetext={money(state.budget)}
          onChange={(e) => app.changeBudget(+e.target.value)}
        />
        <small className={stats.fuel > state.budget ? 'negative' : ''}>
          {money(stats.fuel)} planned · {money(Math.abs(stats.fuel - state.budget))}{' '}
          {stats.fuel > state.budget ? 'over' : 'left'}
        </small>
      </label>
      <div className="actions">
        <button className="btn primary" onClick={() => optimize()}>
          <Sparkles />
          Optimize allocation
        </button>
        <button className="btn light" onClick={() => optimize(0, 2)}>
          Reduce cost &amp; waste
        </button>
      </div>
    </section>
  )
}
export function Assignment({ app }) {
  const { state, stats, selected, pick, setDraft, open } = app
  const [choice, setChoice] = useState(''),
    [source, setSource] = useState(0),
    [shift, setShift] = useState(0)
  const w = stats.rows[selected - 1],
    plan = state.draft
  const all = tripOptions(stats, plan, selected, state.budget)
  const filter = shift > plan.shifts ? 0 : shift
  const matches = all.filter((r) => filter === 0 || r.shift === filter - 1)
  const choices = matches
    .filter((r) => (source === 0 ? !r.donor : source === 1 ? !!r.donor && r.spare > 0 : !!r.donor))
    .sort((a, b) =>
      source === 1
        ? Number(b.feasible) - Number(a.feasible) ||
          (a.lost - (a.donor?.backlog || 0)) - (b.lost - (b.donor?.backlog || 0)) ||
          b.spare - a.spare ||
          b.net - a.net ||
          a.s - b.s
        : 0,
    )
  const active = choices.find((r) => String(r.s) === choice) ?? choices[0]
  function change(s, id) {
    setDraft(assign(plan, s, id))
    setChoice('')
    app.notify(
      id === selected
        ? 'Draft updated for Ward ' + selected + '.'
        : id
          ? 'Truck moved to Ward ' + id + ' in the draft.'
          : 'Truck returned to reserve in the draft.',
    )
  }
  const transferTargets = [
    ...stats.rows
      .filter((row) => row.id !== selected)
      .sort((a, b) => b.backlog - a.backlog || a.id - b.id)
      .map((row) => ({
        value: row.id,
        label:
          'Ward ' +
          row.id +
          ' · ' +
          row.name +
          (row.backlog ? ' (' + tons(row.backlog) + ' left)' : ' (covered)'),
      })),
  ]
  const list = choices.map((r) => ({
    value: r.s,
    label:
      r.t.id +
      ' · ' +
      r.t.cap +
      ' t · ' +
      shifts[r.shift] +
      (r.donor ? ' · Ward ' + r.donor.id + (r.spare > 0 ? ' (' + tons(r.spare) + ' idle)' : '') : ''),
  }))
  return (
    <section className="panel assignment" id="assignment">
      <div className="panelHead">
        <h2>Ward assignment</h2>
        <button className="textBtn" onClick={() => open(selected)}>
          Ward details
        </button>
      </div>
      <div className="form padded">
        <Select
          label="Choose ward"
          value={selected}
          options={wardOptions(stats.rows)}
          onChange={(v) => pick(+v)}
        />
        <div className="wardLoad">
          <div className="row">
            <b>{tons(w.need)} to collect</b>
            <Status row={w} />
          </div>
          <small>
            {tons(w.demand)} generated + {tons(w.opening)} carried over
          </small>
          <div className="loadBar">
            <i style={{ width: (100 * w.collected) / w.need + '%' }} />
          </div>
          <div className="row">
            <span>{tons(w.capacity)} capacity</span>
            <b className={w.backlog ? 'negative' : 'positive'}>
              {w.backlog ? tons(w.backlog) + ' left' : 'Fully covered'}
            </b>
          </div>
        </div>
        <details className="assignedTrips">
          <summary>
            <span>
              {w.trips.length} assigned {w.trips.length === 1 ? 'trip' : 'trips'} · {w.crew} crew
            </span>
            <span>
              Manage <ChevronDown size={15} />
            </span>
          </summary>
          {w.trips.map((r) => (
            <div key={r.s} className="row tripRow">
              <Truck size={19} />
              <div className="twoLines">
                <b>
                  {r.t.id} · {r.t.cap} t
                </b>
                <small>
                  {shifts[r.shift]} · {r.t.crew} crew · {money(r.total)}
                </small>
              </div>
              <Select
                label={'Move ' + r.t.id + ' to another ward'}
                value=""
                options={[{ value: '', label: 'Move to…' }, ...transferTargets]}
                onChange={(v) => v && change(r.s, +v)}
              />
              <button
                aria-label={'Remove ' + r.t.id + ' ' + shifts[r.shift]}
                title="Return to reserve"
                className="square negative"
                onClick={() => change(r.s, 0)}
              >
                <Trash2 />
              </button>
            </div>
          ))}
          {!w.trips.length && <p className="caption">No active trips. Choose a truck below.</p>}
        </details>
        <div className="tripFilter">
          <div className="segmented">
            {['Reserve', 'Under-used', 'Redirect'].map((name, i) => (
              <button
                key={name}
                aria-pressed={source === i}
                onClick={() => {
                  setSource(i)
                  setChoice('')
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <Select
            label="Filter by shift"
            value={filter}
            onChange={(v) => {
              setShift(+v)
              setChoice('')
            }}
            options={options(['All shifts', ...shifts.slice(0, plan.shifts)])}
          />
        </div>
        {active ? (
          <>
            <div className="field">
              <div className="row">
                Choose a truck{' '}
                <small>
                  {choices.length}{' '}
                  {source === 0 ? 'in reserve' : source === 1 ? 'from under-used wards' : 'assigned elsewhere'}
                </small>
              </div>
              <Select label="Choose truck and shift" value={active.s} options={list} onChange={setChoice} />
            </div>
            <div className="tripPreview">
              <div className="row">
                <b>Ward {selected} backlog</b>
                <b className={active.left ? '' : 'positive'}>
                  {tons(w.backlog)} to {tons(active.left)}
                </b>
              </div>
              <small>
                {active.cost > 0 ? '+' : active.cost < 0 ? '−' : ''}
                {money(Math.abs(Math.round(stats.total + active.cost) - Math.round(stats.total)))} total cost
                · {active.t.crew} crew · {money(active.fuel)} fuel after assignment
              </small>
              {active.donor && (
                <small className={active.lost > active.donor.backlog ? 'negative' : ''}>
                  Ward {active.donor.id} backlog changes from {tons(active.donor.backlog)} to{' '}
                  {tons(active.lost)}.
                </small>
              )}
              {!active.feasible && (
                <small className="negative">
                  Over budget by {money(Math.ceil(active.fuel - state.budget))}. Dispatch will be blocked.
                </small>
              )}
              {w.backlog === 0 && (
                <small>This ward is already covered. Adding a trip will not reduce its backlog.</small>
              )}
            </div>
            <button className="btn light" onClick={() => change(active.s, selected)}>
              <Plus />
              {source ? 'Redirect truck' : 'Assign truck'}
            </button>
          </>
        ) : (
          <small>
            {source
              ? 'No other trips available. Try a different shift.'
              : 'No reserve trips here. Try another shift or use Redirect.'}
          </small>
        )}
        {app.changed && (
          <button className="btn primary reviewMobile" onClick={() => app.switchTab(1)}>
            Compare draft
          </button>
        )}
      </div>
    </section>
  )
}
export function Allocation({ app }) {
  return (
    <>
      <Controls app={app} />
      <div className="allocNav">
        <div className="segmented">
          {['Assignments', 'Comparison'].map((label, i) => (
            <button key={label} aria-pressed={app.planTab === i} onClick={() => app.switchTab(i)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className={'allocationWork tab' + app.planTab}>
        <Assignment app={app} key={app.selected} />
        <div className="reviewSide">
          <Comparison app={app} />
          <div className="planLinks">
            <button className="textBtn" onClick={() => app.viewComparison('overview')}>
              View on map
            </button>
            <button className="textBtn" onClick={() => app.viewComparison('analytics')}>
              View analytics
            </button>
          </div>
        </div>
      </div>
      <Directory app={app} allocation />
    </>
  )
}
export function RouteCard({ w }) {
  const points = [w.depot, ...w.stops, w.dump]
  return (
    <section className="panel routeCard">
      <div className="panelHead">
        <h2>Collection route</h2>
        <span className="badge s0">{w.km} km / trip</span>
      </div>
      <div className="padded">
        <small>Simulated route · {w.distance} km to disposal</small>
        <ol className="stops">
          {points.map((p, i) => (
            <li key={i}>
              <i>{i === 0 || i === 4 ? <MapPin size={15} /> : i}</i>
              <div className="twoLines">
                <b>{p}</b>
                <small>
                  {
                    [
                      'Depart depot',
                      'Priority pickup',
                      'Collection stop',
                      'Final pickup',
                      'Unload and log weight',
                    ][i]
                  }
                </small>
              </div>
            </li>
          ))}
        </ol>
        <div className="row">
          <small>Estimated daily fuel</small>
          <b>
            {round(w.litres)} L · {money(w.litres * fuelRate)}
          </b>
        </div>
      </div>
    </section>
  )
}
export function WardDetail({ app }) {
  const { stats, selected, history, allocate, go } = app
  const w = stats.rows[selected - 1]
  return (
    <div className="wardGrid">
      <div className="stack">
        <section className="panel wardSummary">
          <div className="mapView">
            <Shape row={w} />
          </div>
          <div className="padded form">
            <div className="row">
              <h2>Collection needs</h2>
              <Status row={w} />
            </div>
            <Facts
              items={[
                ['Daily demand', tons(w.demand)],
                ['Carried in', tons(w.opening)],
                ['Fleet capacity', tons(w.capacity)],
                ['Backlog left', tons(w.backlog)],
                ['Wasted capacity', w.wasted ? tons(w.wasted) + ' (~' + money(w.wasteCost) + ')' : '0 t'],
                ['Operating cost', money(w.total)],
                ['Forecast from 7 days', tons(w.forecast)],
              ]}
            />
            <div className="wardEquation">
              <b>{tons(w.need)} to collect</b>
              <small>
                {w.backlog
                  ? tons(w.backlog) + ' more capacity needed'
                  : tons(round(w.capacity - w.need)) + ' spare capacity'}
              </small>
              <div className="loadBar">
                <i style={{ width: (100 * w.collected) / w.need + '%' }} />
              </div>
            </div>
            <div className="actions">
              <button className="btn primary" onClick={() => allocate(w.id)}>
                <Truck />
                Allocate work
              </button>
              <button className="btn" onClick={() => go('reports')}>
                <MessageSquareText />
                Report
              </button>
            </div>
          </div>
        </section>
        <section className="panel">
          <div className="panelHead">
            <h2>Ward resources</h2>
            <span className="smallText">
              {w.trips.length} truck {w.trips.length === 1 ? 'trip' : 'trips'}
            </span>
          </div>
          <div className="resources padded">
            <Facts
              items={[
                ['Drivers', w.trips.length],
                ['Collectors', w.crew - w.trips.length],
                ['PPE kits', w.crew],
                ['Handcarts', w.trips.length],
                ['Shovels', w.crew - w.trips.length],
                ['Brooms', w.crew - w.trips.length],
              ]}
            />
            {w.trips.map((r) => (
              <div className="row tripRow" key={r.s}>
                <Truck />
                <span className="twoLines">
                  <b>
                    {r.t.id} · {r.t.name} · {r.t.cap} t
                  </b>
                  <small>
                    {shifts[r.shift]} · {hours[r.shift]} · {r.t.crew} crew
                  </small>
                </span>
                <b>{money(r.total)}</b>
              </div>
            ))}
            {!w.trips.length && <p>This ward needs a truck and crew.</p>}
          </div>
        </section>
      </div>
      <div className="stack">
        <RouteCard w={w} />
        <Trend ward={w.id} history={history} />
      </div>
    </div>
  )
}
export function Reports({ app }) {
  const { stats, state, selected, pick, update, optimize, notify, current, open } = app
  const [tonsExtra, setTons] = useState('3'),
    [note, setNote] = useState('')
  const w = current.rows[selected - 1]
  function send(e) {
    e.preventDefault()
    const text =
      note.trim() ||
      (+tonsExtra
        ? 'High waste at the first stop. Please send additional capacity.'
        : 'Collection update from the field.')
    const report = { ward: selected, note: text, tons: +tonsExtra, time: Date.now(), closed: false }
    update((v) => ({ ...v, reports: [report, ...v.reports] }))
    setNote('')
    if (window.matchMedia('(max-width:900px)').matches)
      requestAnimationFrame(() => document.querySelector('.feed')?.scrollIntoView({ block: 'start' }))
    notify('Report recorded for Ward ' + selected + (+tonsExtra ? ' · +' + tons(+tonsExtra) : ''))
  }
  return (
    <div className="planGrid fieldGrid">
      <div className="stack">
        <section className="panel">
          <div className="panelHead">
            <h2>Worker report</h2>
            <span className="badge s0">Field crew</span>
          </div>
          <form className="form padded" onSubmit={send}>
            <div className="field">
              Reporting ward
              <Select
                label="Reporting ward"
                value={selected}
                options={wardOptions(stats.rows)}
                onChange={(v) => pick(+v)}
              />
            </div>
            <label className="field">
              Extra waste (tons)
              <input
                required
                type="number"
                min="0"
                max="30"
                step="0.1"
                value={tonsExtra}
                onChange={(e) => setTons(e.target.value)}
              />
            </label>
            <label className="field">
              Message
              <textarea
                maxLength={180}
                rows={3}
                placeholder={
                  +tonsExtra
                    ? 'High waste at the first stop. Please send additional capacity.'
                    : 'Collection update from the field.'
                }
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <small>
              Use 0 tons for a message only. Keep reports fictional and omit personal information.
            </small>
            <button className="btn primary" disabled={state.reports.length >= 80}>
              <Send />
              Send report
            </button>
            {state.reports.length >= 80 && (
              <small>Daily demo limit reached. Select another day or reset this simulation.</small>
            )}
          </form>
        </section>
        <section className="panel">
          <div className="panelHead">
            <h2>Dispatched work</h2>
            <span className="smallText">Ward {selected}</span>
          </div>
          <div className="padded">
            {w.trips.map((r) => (
              <div className="row tripRow" key={r.s}>
                <Truck />
                <span className="twoLines">
                  <b>
                    {r.t.id} · {r.t.cap} t
                  </b>
                  <small>
                    {shifts[r.shift]} · {hours[r.shift]} · {r.t.crew} crew
                  </small>
                </span>
              </div>
            ))}
            {!w.trips.length && <p>Awaiting assignment</p>}
            <p className="caption">{[w.depot, ...w.stops, w.dump].join(' · ')}</p>
            <button
              className="textBtn"
              onClick={() => {
                app.showCurrent()
                open(w.id)
              }}
            >
              View route and equipment
            </button>
          </div>
        </section>
      </div>
      <section className="panel feed">
        <div className="panelHead">
          <h2>Field messages</h2>
          <span className="badge s0">{state.reports.filter((r) => !r.closed).length} open</span>
        </div>
        {!state.reports.length && (
          <div className="empty">
            <MessageSquareText />
            No reports yet. Send a simulated pickup update to see the impact on the plan.
          </div>
        )}
        {state.reports.map((r, i) => (
          <article className="padded" key={r.time}>
            <div className="row">
              <button className="textBtn" onClick={() => open(r.ward)}>
                Ward {r.ward} · {stats.rows[r.ward - 1].name}
              </button>
              <small>{timeText(r.time)} IST</small>
            </div>
            <p>{r.note}</p>
            <div className="actions">
              {r.tons > 0 && <span className="badge s2">+{tons(r.tons)}</span>}
              <small>Current backlog · {tons(current.rows[r.ward - 1].backlog)}</small>
              {app.changed && <small>Draft backlog · {tons(stats.rows[r.ward - 1].backlog)}</small>}
            </div>
            {r.closed ? (
              <b className="positive">Acknowledged</b>
            ) : (
              <div className="actions">
                <button className="btn light" onClick={() => optimize(r.ward)}>
                  <Route />
                  Review reroute
                </button>
                <button
                  className="btn"
                  onClick={() =>
                    update((v) => ({
                      ...v,
                      reports: v.reports.map((x) => (x.time === r.time ? { ...x, closed: true } : x)),
                    }))
                  }
                >
                  Acknowledge
                </button>
              </div>
            )}
          </article>
        ))}
      </section>
    </div>
  )
}
