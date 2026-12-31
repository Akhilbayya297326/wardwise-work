import { shifts, round, fuelRate } from './model.mjs'

export function planCsv(stats, current, labels = ['Current', 'Proposed'], distinct = true) {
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
    'Proposed crew',
    'Current trips',
    'Proposed trips',
    'Distance per trip (km)',
    'Disposal',
    'Proposed fuel (L)',
    'Current INR',
    'Proposed INR',
    'Current fuel (INR)',
    'Proposed fuel (INR)',
    'Current collected (t)',
    'Proposed collected (t)',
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
    current.rows[i].total.toFixed(2),
    w.total.toFixed(2),
    (current.rows[i].litres * fuelRate).toFixed(2),
    (w.litres * fuelRate).toFixed(2),
    current.rows[i].collected,
    w.collected,
  ])
  // Omit the duplicate columns when the optimizer has no different schedule.
  const previousFields = new Set([5, 7, 10, 15, 17, 19])
  const selected = header.flatMap((_, i) => (!distinct && previousFields.has(i) ? [] : [i]))
  const titles = header.map((v) =>
    v.replace(
      /^(Current|Proposed) /,
      (_, name) => (distinct ? labels[name === 'Current' ? 0 : 1] : 'Current') + ' ',
    ),
  )
  const cell = (v) => '"' + String(v).replaceAll('"', '""') + '"'
  return '\ufeff' + [titles, ...rows].map((r) => selected.map((i) => cell(r[i])).join(',')).join('\r\n')
}
