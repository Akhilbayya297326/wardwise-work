import React, { useMemo, useState } from 'react'
import { Trash2, Truck, Layers3, IndianRupee, Info } from 'lucide-react'
import { offset, makeWards, evaluate, original, round, types, sum } from './model.mjs'
import { money, tons, Select, options, Dialog } from './ui'
export function useHistory(date, stats) {
  return useMemo(
    () => [
      ...Array.from({ length: 13 }, (_, i) => {
        const day = offset(date, i - 13)
        // The historical roster rotates a few reserve vehicles through service.
        const jobs = [...original.jobs]
        for (let k = 0; k < (Math.floor(Date.parse(day) / 86400000) * 7) % 5; k++) {
          const s = (Math.floor(Date.parse(day) / 86400000) * 17 + k * 3) % 60
          jobs[60 + k] = jobs[s]
          jobs[s] = 0
        }
        return { ...evaluate(makeWards(day), { ...original, jobs }), day }
      }),
      { ...stats, day: date },
    ],
    [date, stats],
  )
}
const metricDefs = [
  ['demand', 'Daily demand', Trash2],
  ['capacity', 'Fleet capacity', Truck],
  ['backlog', 'Collection backlog', Layers3],
  ['unit', 'Cost per ton', IndianRupee],
]
function smooth(pts) {
  return pts
    .map(([x, y], i) => {
      if (!i) return 'M' + x + ',' + y
      const [px, py] = pts[i - 1],
        mx = (px + x) / 2
      return 'C' + mx + ',' + py + ' ' + mx + ',' + y + ' ' + x + ',' + y
    })
    .join(' ')
}
function Spark({ data, id }) {
  const low = Math.min(...data),
    range = Math.max(1, Math.max(...data) - low)
  const d = smooth(data.map((n, i) => [i * 10, 35 - ((n - low) / range) * 30]))
  return (
    <svg className="spark" aria-hidden="true" viewBox="0 0 130 48" preserveAspectRatio="none">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".23" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
        </linearGradient>
      </defs>
      <path d={d + ' L130,48 H0Z'} fill={'url(#' + id + ')'} />
      <path
        d={d}
        stroke="currentColor"
        fill="none"
        strokeLinecap="round"
        strokeWidth="2.25"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
export function Metrics({ history, comparison, active }) {
  const [detail, setDetail] = useState(null)
  const s = history.at(-1)
  const other = comparison && (active === comparison.labels[0] ? comparison.b : comparison.a)
  const otherLabel = comparison?.labels?.find((label) => label !== active)
  const descriptions = {
    demand: [
      tons(s.opening) + ' carried over',
      'Today’s demand includes new waste and field reports. Add the waste left from the previous day to find the total to collect.',
      [
        ['Daily demand', tons(s.demand)],
        ['Carried over', tons(s.opening)],
        ['To collect', tons(s.need)],
      ],
    ],
    capacity: [
      round(s.util) + '% utilized · ' + tons(s.wasted) + ' idle',
      'Capacity adds the payload of every assigned trip. Unused capacity in under-loaded wards wastes fuel and crew cost until trucks are right-sized or reassigned.',
      [
        ['Assigned trips', s.trips.length],
        ['Capacity', tons(s.capacity)],
        ['Projected collection', tons(s.collected)],
        ['Wasted capacity', tons(s.wasted)],
        ['Idle resource cost', money(s.wasteCost)],
      ],
    ],
    backlog: [
      s.priority.length
        ? s.priority.length + ' overloaded ' + (s.priority.length === 1 ? 'ward' : 'wards')
        : 'All wards covered',
      'Backlog adds what each ward cannot collect after its assigned trips. A ward is near capacity from 82% to 100% of its load limit.',
      [
        ['To collect', tons(s.need)],
        ['Projected collection', tons(s.collected)],
        ['Remaining', tons(s.backlog)],
      ],
    ],
    unit: [
      money(s.total) + ' total',
      'Cost per ton divides fuel, crew and maintenance costs by the amount the plan can actually collect. The fuel limit applies only to fuel.',
      [
        ['Total cost', money(s.total)],
        ['Projected collection', tons(s.collected)],
        ['Cost per ton', money(s.unit)],
      ],
    ],
  }
  return (
    <>
      <section className="metrics">
        {metricDefs.map(([key, title, Icon]) => {
          const values = history.map((day) => day[key]),
            n = values.at(-1)
          return (
            <button
              className={'panel metric' + (key === 'backlog' && n > 0 ? ' red' : '')}
              key={key}
              onClick={() => setDetail(key)}
              aria-label={
                title +
                ' · ' +
                (key === 'unit' ? money(n) : tons(n)) +
                (other
                  ? ' · ' + otherLabel + ' ' + (key === 'unit' ? money(other[key]) : tons(other[key]))
                  : '') +
                ' · Show calculation'
              }
            >
              <div className="metricTitle">
                <span>
                  <Icon size={18} />
                </span>
                {title}
                <Info className="metricInfo" size={15} />
              </div>
              <div className="bigNumber">
                {key === 'unit' ? money(n) : n}
                {key !== 'unit' && <span>tons</span>}
              </div>
              <div className="delta">{descriptions[key][0]}</div>
              {other && (
                <div className="otherValue">
                  {otherLabel}
                  <strong>
                    {other[key] === n ? 'Same' : key === 'unit' ? money(other[key]) : tons(other[key])}
                  </strong>
                </div>
              )}
              {n != null && <Spark id={'line' + key} data={values} />}
            </button>
          )
        })}
      </section>
      {detail && (
        <Dialog title={metricDefs.find((m) => m[0] === detail)[1]} close={() => setDetail(null)}>
          <div className="padded form dialogBody">
            <p>{descriptions[detail][1]}</p>
            <div className="mathRows">
              {descriptions[detail][2].map(([label, value]) => (
                <div className="row" key={label}>
                  <span>{label}</span>
                  <b>{value}</b>
                </div>
              ))}
            </div>
            {!(detail === 'unit' && s.unit === null) && <Trend history={history} metric={detail} />}
          </div>
        </Dialog>
      )}
    </>
  )
}
const green = '#0aa36d'
export function DemandChart({ stats, open }) {
  const [index, set] = useState(0)
  const rows = index
    ? stats.rows.slice(index * 10 - 10, index * 10)
    : [...stats.rows].sort((a, b) => b.need - a.need).slice(0, 10)
  const top = Math.max(4, Math.ceil(Math.max(...rows.map((r) => Math.max(r.need, r.capacity))) / 4) * 4)
  return (
    <section className="panel chart">
      <div className="panelHead">
        <h2>Demand vs capacity</h2>
        <Select
          label="Ward group"
          value={index}
          onChange={(n) => set(+n)}
          options={options([
            'Top 10',
            ...Array.from({ length: 6 }, (_, i) => 'Wards ' + (10 * i + 1) + '–' + (10 * i + 10)),
          ])}
        />
      </div>
      <div className="chartLegend">
        <span>
          <i />
          Waste to collect
        </span>
        <span>
          <i />
          Assigned capacity
        </span>
        <small>tons</small>
      </div>
      <div className="bars">
        {[4, 3, 2, 1, 0].map((i) => (
          <div key={i} className="gridLine" style={{ bottom: i * 25 + '%' }}>
            <span>{(i * top) / 4}</span>
          </div>
        ))}
        {rows.map((w) => (
          <button
            key={w.id}
            onClick={() => open(w.id)}
            aria-label={'Ward ' + w.id + ' demand ' + w.need + ' capacity ' + w.capacity}
            className="barPair"
          >
            <i style={{ height: (w.need / top) * 100 + '%' }} />
            <i style={{ height: (w.capacity / top) * 100 + '%' }} />
            <span>W{w.id}</span>
            <small>
              {w.need} / {w.capacity} t
            </small>
          </button>
        ))}
      </div>
    </section>
  )
}
export function Costs({ stats, budget }) {
  const colors = [green, '#59756a', '#9bd8b7']
  let start = 0
  const items = [
    ['Labor', stats.labor],
    ['Fuel', stats.fuel],
    ['Maintenance', stats.maintenance],
  ].map(([name, v], i) => {
    const share = stats.total ? (v / stats.total) * 100 : 0
    const arc = colors[i] + ' ' + start + '% ' + (start + share) + '%'
    start += share
    return { name, v, share, arc, color: colors[i] }
  })
  return (
    <section className="panel chart">
      <div className="panelHead">
        <h2>Operating costs</h2>
        <span className="smallText">Daily split</span>
      </div>
      <div className="costBody">
        <div
          className="ring"
          style={{
            background: stats.total
              ? 'conic-gradient(' + items.map((i) => i.arc).join(',') + ')'
              : 'var(--line)',
          }}
        >
          <div>
            <small>Total cost</small>
            <b>{money(stats.total)}</b>
          </div>
        </div>
        <div className="costKey">
          {items.map((it) => (
            <div key={it.name}>
              <span>
                <i style={{ background: it.color }} />
                {it.name}
              </span>
              <strong>{money(it.v)}</strong>
              <small>{round(it.share)}%</small>
            </div>
          ))}
        </div>
      </div>
      <div className="fuelFoot">
        <span>Fuel budget</span>
        <b className={stats.fuel > budget ? 'negative' : ''}>
          {money(stats.fuel)} / {money(budget)}
        </b>
      </div>
      <div className="fuelFoot">
        <span>Wasted capacity</span>
        <b className={stats.wasted > 0 ? 'negative' : 'positive'}>
          {tons(stats.wasted)} · ~{money(stats.wasteCost)} idle
        </b>
      </div>
    </section>
  )
}
export function Trend({ history, ward, metric }) {
  const [index, set] = useState(13)
  const values = history.map((d) => (ward ? d.rows[ward - 1].demand : d[metric || 'demand']))
  const unit = metric === 'unit' ? money : tons
  const chartId = React.useId()
  const low = Math.floor(Math.min(...values) * 0.95),
    range = Math.max(1, Math.ceil(Math.max(...values) * 1.02) - low)
  const coords = values.map((n, i) => [i * 40, 148 - ((n - low) / range) * 140])
  const d = smooth(coords)
  const fmt = (i) =>
    new Date(history[i].day + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return (
    <section className="panel chart">
      <div className="panelHead">
        <h2>{metric ? '14-day trend' : 'Daily waste trend'}</h2>
        <span className="trendLabel">
          {fmt(index)} · {unit(values[index])}
        </span>
      </div>
      <div className="trend" onPointerLeave={() => set(13)}>
        <svg viewBox="0 0 520 165" preserveAspectRatio="none">
          <defs>
            <linearGradient id={chartId} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor={green} stopOpacity=".24" />
              <stop offset="1" stopColor={green} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3].map((i) => (
            <path key={i} d={'M0 ' + (i * 52 + 4) + 'H520'} stroke="var(--line)" strokeDasharray="5 4" />
          ))}
          <path d={d + 'L520 165H0Z'} fill={'url(#' + chartId + ')'} />
          <path d={d} fill="none" stroke={green} strokeWidth="3" vectorEffect="non-scaling-stroke" />
          {coords.map(([x, y], i) => (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={i === index ? 6 : 3.5}
              fill={green}
              stroke="var(--panel)"
              strokeWidth="1.5"
            />
          ))}
        </svg>
        {values.map((v, i) => (
          <button
            key={i}
            aria-label={fmt(i) + ' ' + unit(v)}
            onPointerEnter={() => set(i)}
            onFocus={() => set(i)}
            onClick={() => set(i)}
          />
        ))}
      </div>
      <div className="trendAxis">
        {[0, 3, 6, 9, 13].map((i) => (
          <span key={i}>{fmt(i)}</span>
        ))}
      </div>
    </section>
  )
}
export function MoreCharts({ stats, history, open }) {
  const rows = stats.priority.slice(0, 6)
  return (
    <>
      <Trend history={history} />
      <section className="panel chart">
        <div className="panelHead">
          <h2>Backlog by ward</h2>
          <span className="smallText">Highest first</span>
        </div>
        <div className="barList">
          {rows.length ? (
            rows.map((r) => (
              <button key={r.id} onClick={() => open(r.id)}>
                <span>Ward {r.id}</span>
                <div>
                  <i style={{ background: '#fa7771', width: (r.backlog / rows[0].backlog) * 100 + '%' }} />
                </div>
                <b>{tons(r.backlog)}</b>
              </button>
            ))
          ) : (
            <p>All waste is covered by this allocation.</p>
          )}
        </div>
      </section>
      <section className="panel chart">
        <div className="panelHead">
          <h2>Truck utilization</h2>
          <span className="smallText">By payload</span>
        </div>
        <div className="barList">
          {types.map((t) => {
            const trips = stats.trips.filter((r) => r.t.cap === t.cap)
            const percent = trips.length
              ? round(sum(trips, (r) => stats.rows[r.ward - 1].util) / trips.length)
              : null
            return (
              <div key={t.name}>
                <span>
                  {t.cap} t · {trips.length} trips
                </span>
                <div>
                  <i style={{ width: (percent || 0) + '%' }} />
                </div>
                <b>{percent == null ? '—' : percent + '%'}</b>
              </div>
            )
          })}
        </div>
        <p className="caption">Loads are shared in proportion to truck capacity at each ward.</p>
      </section>
    </>
  )
}
