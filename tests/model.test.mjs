import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import {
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
test('all three objectives respect a binding fuel budget and the enabled shifts', () => {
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
