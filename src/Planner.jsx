import React, { useState } from 'react'
import {
  Sparkles,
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
} from 'lucide-react'
import {
  assign,
  changes,
  shifts,
  hours,
  N,
  slots,
  shiftOf,
  truckAt,
  statusNames,
  objectives,
  round,
  trip,
  fuelRate,
} from './model.mjs'
import { Select, options, wardOptions, money, tons, Status, Filter, Facts, timeText, shiftLabel } from './ui'
import { Shape, match } from './Map'
import { Trend } from './Charts'

export function Directory({ app, allocation = false }) {
  const { stats, open, pick, selected } = app
  const [q, setQ] = useState(''),
    [filter, setFilter] = useState(0)
  const list = stats.rows.filter((w) => match(w, q) && (filter === 0 || w.status === filter - 1))
  return (
    <section className="panel directory">
      <div className="panelHead">
        <h2>
          {allocation ? 'Truck assignments' : 'All wards'} <span className="count">{list.length}</span>
        </h2>
        <div className="actions">
          <Filter value={q} set={setQ} />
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
              {['Ward', 'Demand', 'Capacity', 'Backlog', 'Trucks', 'Status', ''].map((s) => (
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
                <td>{tons(w.demand)}</td>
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
        {!list.length && <p className="empty">No wards match these filters.</p>}
      </div>
    </section>
  )
}
export function Comparison({ app, compact = false }) {
  const { stats, current, state, changed, apply, reset } = app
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
  ]
  const moved = changes(state.current, state.draft)
  return (
    <section className="panel comparison">
      <div className="panelHead">
        <h2>Plan comparison</h2>
        <span className="smallText">
          {moved.length} trip {moved.length === 1 ? 'change' : 'changes'}
        </span>
      </div>
      <div className="scrollTable">
        <table>
          <thead>
            <tr>
              <th>Metric</th>
              <th>Current</th>
              <th>Proposed</th>
              <th>Change</th>
            </tr>
          </thead>
          <tbody>
            {metrics
              .filter((m, i) => !compact || [0, 1, 2, 8, 9, 10].includes(i))
              .map(([name, get, fmt = (n) => n, better = -1]) => {
                const a = get(current),
                  b = get(stats),
                  delta = a == null || b == null ? 0 : round(b - a)
                return (
                  <tr key={name}>
                    <td>{name}</td>
                    <td>{fmt(a)}</td>
                    <td>
                      <b>{fmt(b)}</b>
                    </td>
                    <td className={delta ? (delta * better > 0 ? 'positive' : 'negative') : ''}>
                      {delta ? (delta > 0 ? '+' : '−') + Math.abs(delta).toLocaleString('en-IN') : '—'}
                    </td>
                  </tr>
                )
              })}
          </tbody>
        </table>
      </div>
      {stats.fuel > state.budget && (
        <div className="warning">
          <TriangleAlert size={17} /> Fuel exceeds budget by {money(stats.fuel - state.budget)}. Adjust trips
          before dispatch.
        </div>
      )}
      {changed ? (
        <div className="padded actions">
          <button className="btn" onClick={reset}>
            <RotateCcw />
            Discard draft
          </button>
          <button className="btn primary" disabled={stats.fuel > state.budget} onClick={apply}>
            <Check />
            Dispatch plan
          </button>
        </div>
      ) : (
        <p className="caption">Change a truck, shift or optimization target to compare a proposal.</p>
      )}
      {moved.length > 0 && (
        <details className="moves">
          <summary>Review {moved.length} changed trips</summary>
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
  const { state, stats, update, mode, setMode, optimize, setDraft, info } = app
  return (
    <section className="panel controls">
      <div className="panelHead">
        <h2>Planning controls</h2>
        <button className="square" aria-label="How optimization works" onClick={info}>
          <Info />
        </button>
      </div>
      <div className="padded form">
        <div className="field">
          Active shifts
          <Select
            label="Active shifts"
            value={state.draft.shifts - 1}
            options={options(shiftLabel)}
            onChange={(v) => setDraft({ ...state.draft, shifts: +v + 1 })}
          />
        </div>
        <small>
          {N} trucks · {state.draft.shifts * N - stats.trips.length} of {state.draft.shifts * N} trips in
          reserve
        </small>
        <div className="field">
          Priority
          <Select label="Priority" value={mode} options={options(objectives)} onChange={(v) => setMode(+v)} />
        </div>
        <label className="field">
          <span className="row">
            Daily fuel budget <b>{money(state.budget)}</b>
          </span>
          <input
            type="range"
            min="10000"
            max="50000"
            step="500"
            value={state.budget}
            onChange={(e) => update((s) => ({ ...s, budget: +e.target.value }))}
          />
        </label>
        <small className={stats.fuel > state.budget ? 'negative' : ''}>
          {money(stats.fuel)} estimated fuel spend · {round(stats.litres)} L
        </small>
        <button className="btn primary" onClick={() => optimize()}>
          <Sparkles />
          Optimize allocation
        </button>
      </div>
    </section>
  )
}
export function Assignment({ app }) {
  const { state, stats, current, selected, pick, setDraft, open } = app
  const [choice, setChoice] = useState(''),
    w = stats.rows[selected - 1],
    plan = state.draft
  const available = slots
    .filter((s) => shiftOf(s) < plan.shifts && plan.jobs[s] !== selected)
    .sort((a, b) => Boolean(plan.jobs[a]) - Boolean(plan.jobs[b]) || a - b)
  const list = available.map((s) => ({
    value: s,
    label:
      shifts[shiftOf(s)] +
      ' · ' +
      truckAt(s).id +
      ' · ' +
      truckAt(s).cap +
      ' t · ' +
      (plan.jobs[s] ? 'Ward ' + plan.jobs[s] : 'Reserve'),
  }))
  const slot = choice !== '' && available.includes(+choice) ? +choice : available[0]
  const donor = plan.jobs[slot]
  function change(s, id) {
    setDraft(assign(plan, s, id))
    setChoice('')
  }
  return (
    <section className="panel assignment" id="assignment">
      <div className="panelHead">
        <h2>Allocate trucks</h2>
        <button className="textBtn" onClick={() => open(selected)}>
          Ward details
        </button>
      </div>
      <div className="form padded">
        <Select
          label="Choose ward"
          value={selected}
          options={wardOptions(stats.rows)}
          onChange={(v) => {
            pick(+v)
            setChoice('')
          }}
        />
        <Facts
          items={[
            ['To collect', tons(w.need)],
            ['Capacity', tons(w.capacity)],
            ['Backlog', tons(w.backlog)],
            ['Crew', w.crew],
          ]}
        />
        <div className="row">
          <Status row={w} />
          <small>Current backlog · {tons(current.rows[w.id - 1].backlog)}</small>
        </div>
        <div>
          {w.trips.map((r) => (
            <div className="row tripRow" key={r.s}>
              <Truck size={20} />
              <div className="twoLines">
                <b>
                  {r.t.id} · {r.t.cap} t
                </b>
                <small>
                  {shifts[r.shift]} · {r.t.crew} crew · {money(r.total)}
                </small>
              </div>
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
          {!w.trips.length && <p className="caption">No active trucks. Assign a trip below.</p>}
        </div>
        {list.length > 0 && (
          <>
            <div className="field">
              Add or redirect a trip
              <Select label="Choose truck and shift" value={slot} options={list} onChange={setChoice} />
            </div>
            {donor > 0 ? (
              <small className="negative">
                Moving this truck leaves{' '}
                {tons(
                  Math.max(
                    0,
                    round(stats.rows[donor - 1].need - stats.rows[donor - 1].capacity + truckAt(slot).cap),
                  ),
                )}{' '}
                in Ward {donor}.
              </small>
            ) : (
              <small>
                Reserve trip · {money(trip(w, slot).total)} · {truckAt(slot).crew} crew
              </small>
            )}
            <button className="btn light" onClick={() => change(slot, selected)}>
              <Plus />
              {donor ? 'Redirect truck' : 'Assign truck'}
            </button>
          </>
        )}
      </div>
    </section>
  )
}
export function Allocation({ app }) {
  return (
    <div className="planGrid">
      <div className="stack">
        <Controls app={app} />
        <Assignment app={app} />
      </div>
      <div className="stack">
        <Comparison app={app} />
        <Directory app={app} allocation />
      </div>
    </div>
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
  const { stats, selected, current, history, allocate, go } = app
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
              <h2>Ward {w.id}</h2>
              <Status row={w} />
            </div>
            <Facts
              items={[
                ['Daily demand', tons(w.demand)],
                ['Carried in', tons(w.opening)],
                ['Fleet capacity', tons(w.capacity)],
                ['Backlog left', tons(w.backlog)],
                ['Operating cost', money(w.total)],
                ['Forecast from 7 days', tons(w.forecast)],
              ]}
            />
            <small>
              Current plan · {tons(current.rows[w.id - 1].capacity)} assigned ·{' '}
              {tons(current.rows[w.id - 1].backlog)} backlog
            </small>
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
    notify('Report sent. Demand updated for Ward ' + selected + '.')
  }
  return (
    <div className="planGrid">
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
                placeholder="High waste at the first stop. Please send additional capacity."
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
            <button className="textBtn" onClick={() => open(w.id)}>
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
              <span className="badge s2">+{tons(r.tons)}</span>
              <small>{tons(stats.rows[r.ward - 1].backlog)} remaining in plan</small>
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
