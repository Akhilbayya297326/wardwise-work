import { validState } from './src/model.mjs'
export const validKey = (key) => /^[a-f0-9-]{36}_20\d\d-\d\d-\d\d$/.test(key)
export const readSql = 'SELECT revision,payload FROM plans WHERE id=?'
export const writeSql =
  'INSERT INTO plans(id, revision, payload) VALUES (?, 1, ?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, revision=plans.revision+1 WHERE plans.revision=? RETURNING revision'
export async function request(store, key, method, body) {
  if (!validKey(key)) return [400, { error: 'Invalid session' }]
  if (method === 'GET') {
    const row = await store.read(key)
    return [
      200,
      row ? { revision: row.revision, state: JSON.parse(row.payload) } : { revision: 0, state: null },
    ]
  }
  if (method !== 'PUT') return [405, { error: 'Unsupported method' }]
  if (!validState(body?.state) || !Number.isSafeInteger(body.revision) || body.revision < 0)
    return [400, { error: 'Check the submitted plan' }]
  const payload = JSON.stringify(body.state)
  if (payload.length > 40000) return [413, { error: 'Plan too large' }]
  const rev = await store.write(key, payload, body.revision)
  return rev ? [200, { revision: rev }] : [409, { error: 'Plan changed' }]
}
