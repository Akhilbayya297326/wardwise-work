// All quantities and assignments are illustrative. A slot is one truck on one shift.
export const places = [
  'K.L. Puram',
  'V.T. Agraharam',
  'Dasannapeta',
  'Ring Road',
  'Phool Bagh',
  'Vuda Colony',
  'Dharmapuri',
  'Babametta',
  'Fort Junction',
  'Three Lamps',
  'Maharajupeta',
  'Ganta Stambham',
  'Clock Tower',
  'P.W. Market',
  'Kota Junction',
  'Kotha Peta',
  'Gajularega',
  'Gollaveedhi',
  'Pattabhi Road',
  'Main Market',
  'M.G. Road',
  'Nawabpeta',
  'Balaji Market',
  'Rythu Bazaar',
  'Kummari Veedhi',
  'Monda Street',
  'Chinna Veedhi',
  'Pedda Veedhi',
  'Kaspa',
  'Railway Station',
  'Ranjani Road',
  'Bogguladhaba',
  'Balaji Nagar',
  'Cantonment',
  'Collectorate',
  'Jonnavalasa',
  'Vizianagaram South',
  'RTC Complex',
  'Mayuri Junction',
  'Lower Tank Bund',
  'Srinivasa Nagar',
  'Ayodhya Nagar',
  'Chintalavalasa',
  'Kothavalasa',
  'NCS Road',
  'Railway Colony',
  'Gandhi Nagar',
  'Ayyannapeta',
  'Ashok Nagar',
  'Kondakarakam',
  'Sai Nagar',
  'Jammu',
  'Pradeep Nagar',
  'Sujatha Nagar',
  'Nellimarla Road',
  'Venkateswara Colony',
  'Kusumagajapathi Nagar',
  'B.C. Colony',
  'Denkada Road',
  'Kanapaka',
]
export const shifts = ['Morning', 'Afternoon', 'Night']
export const hours = ['06:00 – 12:00', '12:00 – 18:00', '18:00 – 00:00']
export const types = [
  { name: 'Mini tipper', cap: 3, kmL: 6.5, crew: 2, service: 4 },
  { name: 'Tipper', cap: 5, kmL: 5, crew: 3, service: 6 },
  { name: 'Compactor', cap: 8, kmL: 3.8, crew: 4, service: 8 },
  { name: 'Heavy compactor', cap: 12, kmL: 3, crew: 5, service: 11 },
]
export const fleet = Array.from({ length: 36 }, (_, i) => ({
  ...types[[1, 0, 1, 2, 0, 1, 2, 0, 1, 3, 0, 1][i % 12]],
  id: 'VZM-' + String(i + 1).padStart(2, '0'),
}))
export const N = fleet.length
export const truckAt = (s) => fleet[s % N]
export const shiftOf = (s) => Math.floor(s / N)
export const slots = Array.from({ length: N * 3 }, (_, s) => s)
export const fuelRate = 94
const single = Array.from({ length: 60 }, (_, i) => ((i * 17 + 8) % 60) + 1)
export const original = { shifts: 2, jobs: slots.map((s) => single[s] || 0) }
export const initial = () => ({ current: original, draft: original, budget: 32000, reports: [], sent: null })
export const round = (n) => Math.round(n * 10) / 10 + 0
export const sum = (list, fn) => list.reduce((a, b) => a + fn(b), 0)
export const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10)
export const offset = (date, d) => new Date(Date.parse(date) + 86400000 * d).toISOString().slice(0, 10)
const random = (n) => {
  const v = Math.sin(n * 76.329 + 41.1) * 4611.31
  return v - Math.floor(v)
}
const busy = {
  3: 2.3,
  7: 1.3,
  12: 2,
  17: 1.2,
  23: 3.4,
  24: 4.6,
  30: 2.8,
  38: 3.9,
  42: 1.9,
  53: 1.1,
  55: 1.6,
  58: 0.9,
}
export function makeWards(date, reports = []) {
  const day = Date.parse(date) / 86400000
  return places.map((name, i) => {
    const id = i + 1,
      cap = truckAt(single.indexOf(id)).cap
    const daily = (d) =>
      round(
        Math.max(
          1,
          (busy[id] ? cap + busy[id] : cap * (0.48 + 0.435 * random(id))) *
            (0.94 + 0.12 * random(d * 71 + id)),
        ),
      )
    const opening = round(random(600 + id) * 0.47)
    const extra = round(sum(reports, (r) => (r.ward === id ? r.tons : 0)))
    const demand = round(daily(day) + extra)
    const forecast = round(sum([1, 2, 3, 4, 5, 6, 7], (i) => daily(day - i)) / 7)
    const distance = round(2.4 + random(21 * i + 2) * 8.4)
    const km = round(distance * 2 + 2.5 + random(id + 3) * 3)
    const depot = ['North', 'Central', 'South'][i % 3] + ' depot'
    const dump = distance > 7 ? 'South processing yard' : 'Central transfer station'
    const stops = [name + ' market', name + ' residential loop', name + ' junction']
    if (!busy[id] && !extra) stops.reverse()
    return {
      id,
      name,
      demand,
      extra,
      forecast,
      opening,
      need: round(demand + opening),
      distance,
      km,
      depot,
      dump,
      stops,
    }
  })
}
export function trip(w, s) {
  const t = truckAt(s),
    shift = shiftOf(s),
    litres = w.km / t.kmL
  const fuel = litres * fuelRate,
    labor = t.crew * (shift === 2 ? 600 : 480),
    maintenance = w.km * t.service
  return { s, shift, t, litres, fuel, labor, maintenance, total: fuel + labor + maintenance }
}
export const statusNames = ['On track', 'Near capacity', 'Overloaded']
export function evaluate(wards, plan) {
  const rows = wards.map((w) => ({ ...w, trips: [], capacity: 0, crew: 0, total: 0, litres: 0 }))
  const trips = []
  plan.jobs.slice(0, plan.shifts * N).forEach((id, s) => {
    if (!id) return
    const w = rows[id - 1],
      r = trip(w, s)
    w.trips.push(r)
    trips.push({ ...r, ward: id })
    w.capacity += r.t.cap
    w.crew += r.t.crew
    w.total += r.total
    w.litres += r.litres
  })
  for (const w of rows) {
    w.backlog = round(Math.max(0, w.need - w.capacity))
    w.collected = round(w.need - w.backlog)
    w.wasted = round(Math.max(0, w.capacity - w.collected))
    w.wasteCost = w.capacity ? Math.round(w.total * (w.wasted / w.capacity)) : 0
    w.status = w.backlog > 0 ? 2 : w.need >= 0.82 * w.capacity ? 1 : 0
    w.util = w.capacity ? (w.collected / w.capacity) * 100 : 0
  }
  const priority = rows.filter((w) => w.backlog).sort((a, b) => b.backlog - a.backlog || a.id - b.id)
  const underused = rows
    .filter((w) => w.capacity > 0 && w.util < 65)
    .sort((a, b) => b.wasted - a.wasted || a.id - b.id)
  const totals = {}
  for (const key of ['demand', 'opening', 'need', 'capacity', 'crew', 'backlog', 'collected'])
    totals[key] = round(sum(rows, (r) => r[key]))
  for (const key of ['fuel', 'labor', 'maintenance', 'litres', 'total'])
    totals[key] = sum(trips, (r) => r[key])
  return {
    ...totals,
    rows,
    trips,
    priority,
    underused,
    wasted: round(Math.max(0, totals.capacity - totals.collected)),
    wasteCost: sum(rows, (r) => r.wasteCost),
    util: totals.capacity ? (100 * totals.collected) / totals.capacity : 0,
    coverage: (100 * totals.collected) / totals.need,
    unit: totals.collected ? totals.total / totals.collected : null,
  }
}
export function assign(plan, s, id) {
  const jobs = [...plan.jobs]
  jobs[s] = id
  return { ...plan, jobs }
}
export const objectives = [
  'Minimize backlog',
  'Highest demand first',
  'Reduce cost and waste',
  'Use reserves only',
]
// Every option includes the lost capacity at the donor, if applicable.
export function tripOptions(stats, plan, ward, budget) {
  const w = stats.rows[ward - 1]
  return slots
    .filter((s) => shiftOf(s) < plan.shifts && plan.jobs[s] !== ward)
    .map((s) => {
      const donor = stats.rows[plan.jobs[s] - 1]
      const route = trip(w, s),
        old = donor && trip(donor, s)
      const fuel = stats.fuel + route.fuel - (old?.fuel || 0)
      const left = round(Math.max(0, w.backlog - route.t.cap))
      const lost = donor ? round(Math.max(0, donor.need - donor.capacity + route.t.cap)) : 0
      const net = round(w.backlog - left - lost + (donor?.backlog || 0))
      return {
        ...route,
        donor,
        spare: donor ? donor.wasted : 0,
        fuel,
        left,
        lost,
        net,
        cost: route.total - (old?.total || 0),
        feasible: fuel <= budget,
      }
    })
    .sort(
      (a, b) =>
        Number(b.feasible) - Number(a.feasible) ||
        b.net - a.net ||
        a.left - b.left ||
        Number(!!a.donor) - Number(!!b.donor) ||
        a.cost - b.cost ||
        a.s - b.s,
    )
}

// Bounded local search. Each step considers reassignment, activation, release and
// pair swaps, accounting for the effect on both endpoints of each route change.
function search(wards, plan, budget, mode, focus) {
  const jobs = [...plan.jobs],
    size = N * plan.shifts
  const init = evaluate(wards, plan),
    caps = [0, ...init.rows.map((w) => w.capacity)]
  const costs = wards.map((w) => slots.slice(0, size).map((s) => trip(w, s)))
  const cap = slots.map((s) => truckAt(s).cap)
  const penalty = (id, c) => {
    if (!id) return 0
    const w = wards[id - 1],
      left = Math.max(0, w.need - c)
    if (mode === 2) return left * (380 + (focus === id ? 100000 : 0)) + (c === 0 ? 50000 : 0)
    const score = 0.4 * w.opening + 0.3 * w.forecast + 0.2 * (1 - w.distance / 12) + 0.1 * w.extra
    return (
      left *
        (25000 + (mode === 1 ? w.need * 8000 : score * 500) + (focus === id ? 100000 : 0)) +
      (left > 0.001 ? 600 : 0) +
      (c === 0 ? 50000 : 0)
    )
  }
  let fuel = init.fuel
  const maxSteps = mode === 2 ? 250 : 120
  for (let step = 0; step < maxSteps; step++) {
    let best = 0.01,
      move = null
    const consider = (a, b, j) => {
      // j is the other slot for swaps
      const from = jobs[a],
        swap = j !== undefined
      if (from === b || (mode === 3 && (from || swap))) return
      const diff = cap[a] - (swap ? cap[j] : 0)
      if (swap && !diff && shiftOf(a) === shiftOf(j)) return
      const x = from ? costs[from - 1] : null,
        y = b ? costs[b - 1] : null
      const net = (key) =>
        (y ? y[a][key] : 0) - (x ? x[a][key] : 0) + (swap ? (x?.[j][key] || 0) - (y?.[j][key] || 0) : 0)
      const change = net('fuel')
      if (fuel + change > budget + 1e-6 && change >= -0.001) return
      const gain =
        penalty(from, caps[from]) +
        penalty(b, caps[b]) -
        penalty(from, caps[from] - diff) -
        penalty(b, caps[b] + diff) -
        net('total') +
        Math.max(0, Math.min(-change, fuel - budget)) * 1000000
      if (gain > best) {
        best = gain
        move = { a, b, j, change, diff, from }
      }
    }
    for (let a = 0; a < size; a++) {
      for (let id = 0; id <= wards.length; id++) {
        if (!id || mode === 2 || caps[id] < wards[id - 1].need) consider(a, id)
      }
      for (let j = 0; j < a; j++) consider(a, jobs[j], j)
    }
    if (!move) break
    const { a, b, j, from, diff, change } = move
    caps[from] -= diff
    caps[b] += diff
    fuel += change
    jobs[a] = b
    if (j !== undefined) jobs[j] = from
  }
  const result = { shifts: plan.shifts, jobs }
  const stats = evaluate(wards, result)
  const score = stats.total + sum(stats.rows, (r) => penalty(r.id, r.capacity))
  return { result, stats, score }
}
export function optimize(wards, plan, budget, mode = 0, focus = 0, baseline = original) {
  // An earlier draft may be a poor starting point for a tighter budget.
  // Compare it to the dispatched roster and to a fresh schedule.
  if (mode === 3) return search(wards, plan, budget, mode, focus).result
  const seeds = [plan.jobs, baseline.jobs, slots.map(() => 0)]
  const tried = new Set()
  const options = []
  for (const jobs of seeds) {
    const key = jobs.slice(0, plan.shifts * N).join(',')
    if (tried.has(key)) continue
    tried.add(key)
    const start = jobs.slice(0, plan.shifts * N).concat(plan.jobs.slice(plan.shifts * N))
    options.push(search(wards, { ...plan, jobs: start }, budget, mode, focus))
  }
  // The high-volume ordering sometimes finds a better constrained solution.
  if (!mode && !focus && options.every((o) => o.stats.backlog > 0)) {
    const other = search(
      wards,
      { ...plan, jobs: baseline.jobs.slice(0, plan.shifts * N).concat(plan.jobs.slice(plan.shifts * N)) },
      budget,
      1,
      0,
    )
    if (options.every((o) => o.stats.backlog > other.stats.backlog)) options.push(other)
  }
  options.sort(
    (a, b) =>
      Math.max(0, a.stats.fuel - budget) - Math.max(0, b.stats.fuel - budget) ||
      (mode === 0 && !focus ? a.stats.backlog - b.stats.backlog : 0) ||
      a.score - b.score ||
      changes(plan, a.result).length - changes(plan, b.result).length,
  )
  const winner = options[0].result
  // Equivalent trucks cost the same. Retain existing crews and routes wherever possible.
  const stable = [...winner.jobs]
  for (let s = 0; s < plan.shifts * N; s++) {
    if (stable[s] === baseline.jobs[s]) continue
    const replacement = stable.findIndex(
      (id, j) =>
        shiftOf(j) === shiftOf(s) &&
        id === baseline.jobs[s] &&
        id !== baseline.jobs[j] &&
        truckAt(j).cap === truckAt(s).cap,
    )
    if (replacement >= 0) [stable[s], stable[replacement]] = [stable[replacement], stable[s]]
  }
  return { ...winner, jobs: stable }
}
export function changes(a, b) {
  return slots
    .map((s) => ({
      s,
      from: shiftOf(s) < a.shifts ? a.jobs[s] : 0,
      to: shiftOf(s) < b.shifts ? b.jobs[s] : 0,
    }))
    .filter((r) => r.from !== r.to)
}
// Both schedules are evaluated against the same demand, including new field reports.
export function comparePlans(wards, state, mode = 0, requestSuggestion = false) {
  const { current, draft, previous, budget } = state
  const edited = changes(current, draft).length > 0 || current.shifts !== draft.shifts
  let kind = 'draft',
    left = current,
    right = draft
  if (!edited) {
    if (requestSuggestion) {
      const locked = mode === 3 && evaluate(wards, current).fuel > budget
      right = locked ? current : optimize(wards, current, budget, mode, 0, current)
      kind = locked ? 'locked' : changes(current, right).length ? 'suggestion' : 'same'
    } else if (previous) {
      kind = 'history'
      left = previous
      right = current
    } else {
      kind = 'same'
      left = current
      right = current
    }
  }
  const moves = changes(left, right)
  const a = evaluate(wards, left)
  const b = evaluate(wards, right)
  const labels = kind === 'history' ? ['Previous', 'Current'] : ['Current', 'Proposed']
  return {
    kind,
    left,
    right,
    a,
    b,
    labels,
    moves,
    distinct: moves.length > 0 || left.shifts !== right.shifts,
  }
}

export function dispatchPlan(state, time = Date.now()) {
  return { ...state, previous: state.current, current: state.draft, sent: time }
}

export function validState(v) {
  const int = (a, min, max) => Number.isInteger(a) && a >= min && a <= max
  const validPlan = (p) =>
    p &&
    int(p.shifts, 1, 3) &&
    Array.isArray(p.jobs) &&
    p.jobs.length === 3 * N &&
    p.jobs.every((a) => int(a, 0, 60))
  return (
    !!v &&
    validPlan(v.current) &&
    validPlan(v.draft) &&
    (v.previous === undefined || validPlan(v.previous)) &&
    int(v.budget, 0, 100000) &&
    Array.isArray(v.reports) &&
    v.reports.length <= 80 &&
    v.reports.every(
      (r) =>
        r &&
        int(r.ward, 1, 60) &&
        Number.isFinite(r.tons) &&
        r.tons >= 0 &&
        r.tons <= 30 &&
        typeof r.note === 'string' &&
        r.note.length <= 180 &&
        int(r.time, 1, 1e13) &&
        typeof r.closed === 'boolean',
    ) &&
    (v.sent === null || int(v.sent, 1, 1e13))
  )
}

// A worker can submit a pickup while another browser edits the draft.
// Keep independent edits together. A dispatcher must review any newer version.
export function mergeConcurrent(base, local, remote) {
  if (!validState(base) || !validState(local) || !validState(remote)) return null
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  if (same(local, remote)) return remote
  if (local.sent !== base.sent || !same(local.current, base.current)) return null
  const result = { ...remote }
  for (const key of ['draft', 'budget']) {
    if (same(local[key], base[key])) continue
    if (remote.sent !== base.sent || (!same(remote[key], base[key]) && !same(remote[key], local[key])))
      return null
    result[key] = local[key]
  }
  const oldTime = new Set(base.reports.map((r) => r.time))
  const messages = new Map(remote.reports.map((r) => [r.time, r]))
  if (base.reports.some((r) => !messages.has(r.time) || !local.reports.some((l) => l.time === r.time)))
    return null
  for (const entry of local.reports) {
    const existing = messages.get(entry.time)
    if (!existing) {
      messages.set(entry.time, entry)
      continue
    }
    if (!oldTime.has(entry.time) && !same(entry, existing)) return null
    messages.set(entry.time, { ...existing, closed: existing.closed || entry.closed })
  }
  result.reports = [...messages.values()].sort((a, b) => b.time - a.time)
  return validState(result) ? result : null
}
