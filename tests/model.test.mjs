import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import {
  tripOptions,
  mergeConcurrent,
  initial,
  original,
  makeWards,
  evaluate,
  assign,
  changes,
  optimize,
  validState,
  round,
  offset,
  truckAt,
  N,
} from '../src/model.mjs'
import { planCsv } from '../src/export.mjs'
import { readSql, writeSql, request } from '../api.mjs'
const day = '2026-12-31'
const wards = makeWards(day)
const base = evaluate(wards, original)
test('60 numbered shapes contain their matching label points', () => {
  const shapes = JSON.parse(readFileSync('src/wards.json'))
  assert.equal(shapes.length, 60)
  for (const [idx, g] of shapes.entries()) {
    assert.equal(g.id, idx + 1)
    const { x, y, points } = g
    let inside = false
    for (let j = 0, k = points.length - 1; j < points.length; k = j++) {
      const [a, b] = points[j],
        [c, d] = points[k]
      if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) inside = !inside
    }
    assert.ok(inside, 'Ward ' + g.id)
  }
})
test('demand, carried waste, fuel and cost reconcile', () => {
  assert.equal(base.rows.length, 60)
  assert.equal(base.trips.length, 60)
  assert.equal(base.backlog, 30.4)
  assert.equal(base.priority.length, 12)
  assert.equal(round(base.collected + base.backlog), round(base.demand + base.opening))
  assert.equal(round(base.total), round(base.labor + base.fuel + base.maintenance))
  assert.equal(base.unit, base.total / base.collected)
  assert.equal(round(base.litres * 94), round(base.fuel))
})
test('reassignment releases the old ward without creating trucks or workers', () => {
  const a = assign(original, 0, 24),
    after = evaluate(wards, a)
  assert.equal(after.capacity, base.capacity)
  assert.equal(after.crew, base.crew)
  assert.equal(after.rows[original.jobs[0] - 1].capacity, 0)
  assert.equal(after.rows[23].capacity, base.rows[23].capacity + truckAt(0).cap)
  assert.deepEqual(changes(original, a), [{ from: original.jobs[0], to: 24, s: 0 }])
})
test('inactive shifts release all trips, adding a shift does not invent allocations', () => {
  assert.equal(evaluate(wards, { ...original, shifts: 1 }).trips.length, 36)
  assert.equal(evaluate(wards, { ...original, shifts: 3 }).capacity, base.capacity)
  const closed = evaluate(wards, { ...original, jobs: original.jobs.map(() => 0) })
  assert.equal(closed.unit, null)
  assert.equal(closed.backlog, closed.need)
})
test('a report increases demand and backlog in both scenarios by the right amount', () => {
  const reported = makeWards(day, [{ ward: 24, tons: 3 }])
  const updated = evaluate(reported, original)
  assert.equal(updated.backlog, round(base.backlog + 3))
  const draft = assign(original, 60, 24)
  assert.equal(evaluate(reported, draft).rows[23].backlog, 3.1)
  const plan = optimize(reported, draft, 32000, 0, 24)
  assert.equal(evaluate(reported, plan).rows[23].backlog, 0)
})
test('default redistribution improves service across two weeks', () => {
  for (let i = 0; i < 14; i++) {
    const w = makeWards(offset(day, -i))
    const proposal = optimize(w, original, 32000)
    const v = evaluate(w, proposal)
    assert.ok(v.fuel <= 32000)
    assert.ok(v.backlog < evaluate(w, original).backlog)
    assert.ok(v.rows.every((r) => r.capacity > 0))
    assert.equal(new Set(v.trips.map((r) => r.s)).size, v.trips.length)
  }
})
test('all three redistribution objectives respect a binding fuel budget and the enabled shifts', () => {
  for (const shifts of [1, 2, 3])
    for (const mode of [0, 1, 2]) {
      for (const budget of [10000, 21000, 32000]) {
        const proposal = optimize(wards, { ...original, shifts }, budget, mode)
        assert.ok(validState({ ...initial(), draft: proposal }))
        const stats = evaluate(wards, proposal)
        assert.ok(stats.fuel <= budget + 1e-6)
        assert.ok(stats.trips.every((t) => t.s < N * shifts))
        assert.ok(stats.rows.every((w) => w.collected <= w.capacity && w.backlog >= 0))
      }
    }
})
test('malformed assignments, shifts and reports are rejected', () => {
  assert.ok(validState(initial()))
  assert.ok(!validState({ ...initial(), draft: assign(original, 1, 62) }))
  assert.ok(!validState({ ...initial(), current: { ...original, shifts: 5 } }))
  assert.ok(!validState({ ...initial(), reports: [{ ward: 1, tons: -1 }] }))
})
test('database round-trip, session isolation and optimistic locking', async () => {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync('drizzle/0000_plans.sql', 'utf8'))
  const store = {
    read: (key) => db.prepare(readSql).get(key),
    write: (...args) => db.prepare(writeSql).get(...args)?.revision,
  }
  const key = crypto.randomUUID() + '_' + day,
    state = initial()
  assert.equal((await request(store, key, 'PUT', { state, revision: 0 }))[1].revision, 1)
  assert.equal((await request(store, key, 'PUT', { state, revision: 0 }))[0], 409)
  assert.equal((await request(store, key, 'PUT', { state, revision: 1 }))[1].revision, 2)
  assert.deepEqual((await request(store, key, 'GET'))[1].state, state)
  assert.equal((await request(store, crypto.randomUUID() + '_' + day, 'GET'))[1].state, null)
  assert.equal((await request(store, key, 'PUT', { state: null, revision: 2 }))[0], 400)
  db.close()
})

test('tightening the fuel ceiling works from either baseline or previous proposal', () => {
  const snapshot = structuredClone(original)
  const full = optimize(wards, original, 32000)
  const stats = evaluate(wards, full)
  assert.equal(stats.backlog, 0)
  assert.equal(Math.round(stats.fuel), 22674)
  assert.equal(Math.round(stats.total), 124813)
  assert.equal(changes(original, full).length, 48)
  for (const seed of [original, full]) {
    const before = structuredClone(seed)
    const tight = evaluate(wards, optimize(wards, seed, 21000))
    assert.equal(tight.backlog, 7.9)
    assert.equal(Math.round(tight.fuel), 20986)
    assert.deepEqual(seed, before)
  }
  assert.deepEqual(original, snapshot)
})
test('every reserve and donor preview matches the applied trip and fuel budget', () => {
  for (const id of [24, 12, 60]) {
    const options = tripOptions(base, original, id, 21000)
    for (const o of options) {
      const after = evaluate(wards, assign(original, o.s, id))
      assert.equal(round(base.backlog - after.backlog), o.net)
      assert.equal(after.rows[id - 1].backlog, o.left)
      assert.equal(round(after.total - base.total), round(o.cost))
      assert.equal(round(after.fuel), round(o.fuel))
      assert.equal(o.feasible, after.fuel <= 21000)
      if (o.donor) assert.equal(o.lost, after.rows[original.jobs[o.s] - 1].backlog)
    }
  }
  const [best] = tripOptions(base, original, 24, 32000).filter((o) => !o.donor)
  assert.equal(best.s, 63)
  assert.equal(best.left, 0)
  assert.equal(round(base.backlog - best.net), 25.3)
})
test('reserves-only proposals preserve all assignments, including edits, under feasible budgets', () => {
  const proposal = optimize(wards, original, 32000, 3)
  const additions = changes(original, proposal)
  assert.equal(additions.length, 12)
  assert.ok(additions.every((item) => !item.from && item.to))
  assert.equal(evaluate(wards, proposal).backlog, 0)
  assert.equal(Math.round(evaluate(wards, proposal).fuel), 24694)
  const edited = assign(original, 63, 24)
  const tight = optimize(wards, edited, 22000, 3)
  assert.ok(changes(edited, tight).every((item) => !item.from && item.to))
  assert.ok(evaluate(wards, tight).fuel <= 22000)
})
const report = { ward: 24, tons: 3, note: 'Additional pickups', time: 1000, closed: false }
test('concurrent worker messages, acknowledgements and planner edits combine in either order', () => {
  const start = initial()
  const local = { ...start, draft: assign(original, 63, 24) }
  const remote = { ...start, reports: [report] }
  const expected = { ...local, reports: [report] }
  assert.deepEqual(mergeConcurrent(start, local, remote), expected)
  assert.deepEqual(mergeConcurrent(start, remote, local), expected)
  const next = { ...report, time: 2000, ward: 12 }
  const both = mergeConcurrent(start, remote, { ...start, reports: [next] })
  assert.deepEqual(both.reports, [next, report])
  const closed = { ...report, closed: true }
  const acknowledged = { ...remote, reports: [closed] }
  assert.deepEqual(mergeConcurrent(remote, both, acknowledged).reports, [next, closed])
  assert.deepEqual(mergeConcurrent(remote, acknowledged, acknowledged), acknowledged)
})
test('a newer report blocks stale dispatch and two incompatible drafts require review', () => {
  const start = initial()
  const edited = { ...start, draft: assign(original, 63, 24) }
  const sent = { ...edited, current: edited.draft, sent: 4000 }
  const incoming = { ...start, reports: [report] }
  assert.equal(mergeConcurrent(start, sent, incoming), null)
  assert.equal(mergeConcurrent(start, edited, { ...start, draft: assign(original, 63, 12) }), null)
  assert.equal(mergeConcurrent(start, edited, sent), null)
  assert.deepEqual(mergeConcurrent(start, incoming, sent), { ...sent, reports: [report] })
})
test('demo sequence accounts for extra waste before and after reroute', () => {
  const field = makeWards(day, [report])
  const draft = assign(original, 63, 24)
  const after = evaluate(field, original)
  assert.equal(after.backlog, 33.4)
  assert.equal(after.rows[23].backlog, 8.1)
  assert.equal(evaluate(field, draft).rows[23].backlog, 0.1)
  const rerouted = evaluate(field, optimize(field, draft, 32000, 0, 24))
  assert.equal(rerouted.backlog, 0)
  assert.equal(Math.round(rerouted.total), 125365)
  assert.equal(Math.round(rerouted.fuel), 22723)
})

test('CSV includes all 60 wards and matches the city and ward comparisons', () => {
  const draft = evaluate(wards, assign(original, 63, 24))
  const output = planCsv(draft, base)
  assert.ok(!/NaN|undefined|null/.test(output))
  const [header, ...rows] = output
    .trim()
    .split('\r\n')
    .map((row) => row.slice(1, -1).split('","'))
  assert.equal(rows.length, 60)
  assert.ok(rows.every((r) => r.length === header.length))
  for (const [i, values] of rows.entries()) {
    assert.equal(Number(values[0]), i + 1)
    assert.equal(Number(values[7]), base.rows[i].backlog)
    assert.equal(Number(values[8]), draft.rows[i].backlog)
    assert.equal(Number(values[6]), draft.rows[i].capacity)
  }
  assert.match(rows[23][11], /VZM-28 Afternoon/)
  for (const [idx, total] of [
    [15, base.total],
    [16, draft.total],
    [17, base.fuel],
    [18, draft.fuel],
    [19, base.collected],
    [20, draft.collected],
  ]) {
    assert.ok(Math.abs(rows.reduce((sum, r) => sum + Number(r[idx]), 0) - total) < 0.31)
  }
  const renamed = structuredClone(draft)
  renamed.rows[23].name = 'Market, "east"'
  assert.ok(planCsv(renamed, base).includes('"Market, ""east"""'))
})

import { comparePlans, dispatchPlan } from '../src/model.mjs'
test('a clean day hides the proposed solution until requested, then compares without editing worker assignments', () => {
  const state = initial(),
    before = structuredClone(state)
  const hidden = comparePlans(wards, state)
  assert.equal(hidden.kind, 'same')
  assert.equal(hidden.distinct, false)
  assert.equal(hidden.a.backlog, 30.4)
  assert.equal(hidden.b.backlog, 30.4)
  assert.equal(hidden.moves.length, 0)

  const c = comparePlans(wards, state, 0, true)
  assert.equal(c.kind, 'suggestion')
  assert.equal(c.distinct, true)
  assert.deepEqual(c.labels, ['Current', 'Proposed'])
  assert.equal(c.a.backlog, 30.4)
  assert.equal(c.b.backlog, 0)
  assert.equal(c.b.coverage, 100)
  assert.equal(c.moves.length, 48)
  assert.deepEqual(c.right, optimize(wards, original, state.budget))
  assert.deepEqual(state, before)
  assert.equal(comparePlans(wards, { ...state, budget: 21000 }, 0, true).b.backlog, 7.9)
  assert.equal(comparePlans(wards, state, 3, true).moves.length, 12)
})
test('a manual draft supersedes the automatic proposal, dispatch preserves the comparison', () => {
  const draft = assign(original, 63, 24)
  const s = { ...initial(), draft }
  const c = comparePlans(wards, s)
  assert.equal(c.kind, 'draft')
  assert.equal(c.b.backlog, 25.3)
  const sent = JSON.parse(JSON.stringify(dispatchPlan(s, 123)))
  assert.ok(validState(sent))
  assert.equal(validState({ ...sent, previous: {} }), false)
  const h = comparePlans(wards, sent)
  assert.equal(h.kind, 'history')
  assert.deepEqual(h.labels, ['Previous', 'Current'])
  assert.deepEqual(h.moves, c.moves)
  assert.equal(h.b.backlog, 25.3)
  assert.equal(h.a.backlog, 30.4)
  const reportDay = comparePlans(makeWards(day, [report]), sent)
  assert.equal(reportDay.a.demand, reportDay.b.demand)
  assert.equal(reportDay.a.rows[23].backlog, 8.1)
  assert.equal(reportDay.b.rows[23].backlog, 0.1)
  const csv = planCsv(h.b, h.a, h.labels, h.distinct).split('\r\n')
  assert.match(csv[0], /"Previous backlog \(t\)","Current backlog \(t\)"/)
  assert.ok(!csv[0].includes('Proposed'))
  const next = comparePlans(wards, sent, 0, true)
  assert.equal(next.kind, 'suggestion')
  assert.equal(next.a.backlog, 25.3)
  assert.equal(next.b.backlog, 0)
  const latest = dispatchPlan({ ...sent, draft: next.right }, 234)
  assert.deepEqual(latest.previous, sent.current)
  assert.equal(comparePlans(wards, latest).b.backlog, 0)
})
test('a locked budget or no available reserve has a single current column', () => {
  const locked = comparePlans(wards, { ...initial(), budget: 10000 }, 3, true)
  assert.equal(locked.kind, 'locked')
  const full = optimize(wards, original, 32000, 3)
  const same = comparePlans(wards, { ...initial(), current: full, draft: full }, 3)
  assert.equal(same.kind, 'same')
  for (const c of [locked, same]) {
    assert.equal(c.distinct, false)
    const titles = planCsv(c.b, c.a, c.labels, c.distinct).split('\r\n')[0]
    assert.equal(titles.includes('Proposed'), false)
    assert.equal(titles.match(/Current backlog/g).length, 1)
  }
})
test('vercel serverless handler round-trip and validation', async () => {
  const { default: handler } = await import('../api/plan/[key].js')
  const makeRes = () => {
    const res = { headers: {}, statusCode: 200, body: null }
    res.setHeader = (k, v) => (res.headers[k] = v)
    res.status = (code) => {
      res.statusCode = code
      return res
    }
    res.json = (data) => {
      res.body = data
      return res
    }
    return res
  }
  const key = crypto.randomUUID() + '_' + day
  const state = initial()
  const bad = await handler({ method: 'GET', query: { key: 'bad-key' } }, makeRes())
  assert.equal(bad.statusCode, 400)
  const empty = await handler({ method: 'GET', query: { key } }, makeRes())
  assert.equal(empty.statusCode, 200)
  assert.equal(empty.body.revision, 0)
  assert.equal(empty.body.state, null)
  const put1 = await handler({ method: 'PUT', query: { key }, body: { revision: 0, state } }, makeRes())
  assert.equal(put1.statusCode, 200)
  assert.equal(put1.body.revision, 1)
  const conflict = await handler({ method: 'PUT', query: { key }, body: { revision: 0, state } }, makeRes())
  assert.equal(conflict.statusCode, 409)
  const get1 = await handler({ method: 'GET', query: { key } }, makeRes())
  assert.equal(get1.statusCode, 200)
  assert.equal(get1.body.revision, 1)
  assert.deepEqual(get1.body.state, state)
  const huge = await handler(
    { method: 'PUT', query: { key }, body: { revision: 1, state, pad: 'a'.repeat(85 * 1024) } },
    makeRes(),
  )
  assert.equal(huge.statusCode, 413)
})
test('resource waste tracking and mode 2 reduce operational cost and wasted capacity', () => {
  assert.equal(base.wasted, 52.9)
  assert.ok(base.wasteCost > 0)
  assert.equal(base.underused.length, 10)
  const costOpt = optimize(wards, original, 32000, 2)
  const after = evaluate(wards, costOpt)
  assert.ok(after.total < base.total, 'Expected lower total operational cost')
  assert.ok(after.fuel < base.fuel, 'Expected lower fuel spend')
  assert.ok(after.wasted < base.wasted, 'Expected less wasted capacity')
  assert.ok(after.backlog < base.backlog, 'Expected lower backlog')
  assert.ok(after.unit < base.unit, 'Expected lower cost per ton')
})
