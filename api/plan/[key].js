import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { request } from '../../api.mjs'
import { createMongoStore, createSqliteStore } from '../../store.mjs'

const fallbackSchema = `CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL,
  payload TEXT NOT NULL
);`

async function getStore() {
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI
  if (mongoUri) return createMongoStore(mongoUri)
  return createSqliteStore(join(tmpdir(), 'wardwise-plans.sqlite'), fallbackSchema)
}

function parseBody(body) {
  if (typeof body !== 'string') return body
  if (Buffer.byteLength(body, 'utf8') > 80 * 1024) return { __tooLarge: true }
  try {
    return JSON.parse(body)
  } catch {
    return null
  }
}

/**
 * Vercel Serverless Function handler for /api/plan/:key.
 */
export default async function handler(req, res) {
  const rawKey = req.query?.key
  const key = Array.isArray(rawKey) ? rawKey[0] : rawKey ?? ''
  let body
  if (req.method === 'PUT') {
    body = parseBody(req.body)
    if (body?.__tooLarge) {
      res.setHeader('Cache-Control', 'no-store')
      return res.status(413).json({ error: 'Plan too large' })
    }
  }
  const store = await getStore()
  const [status, data] = await request(store, key, req.method, body)
  res.setHeader('Cache-Control', 'no-store')
  return res.status(status).json(data)
}
