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

const maxBodyBytes = 80 * 1024

function parseBody(req) {
  const contentLength = Number(req.headers?.['content-length'])
  if (Number.isFinite(contentLength) && contentLength > maxBodyBytes) return { __tooLarge: true }
  const body = req.body
  if (typeof body === 'string') {
    if (Buffer.byteLength(body, 'utf8') > maxBodyBytes) return { __tooLarge: true }
    try {
      return JSON.parse(body)
    } catch {
      return null
    }
  }
  if (body && typeof body === 'object') {
    if (Buffer.byteLength(JSON.stringify(body), 'utf8') > maxBodyBytes) return { __tooLarge: true }
  }
  return body
}

/**
 * Vercel Serverless Function handler for /api/plan/:key.
 */
export default async function handler(req, res) {
  const rawKey = req.query?.key
  const key = Array.isArray(rawKey) ? rawKey[0] : rawKey ?? ''
  let body
  if (req.method === 'PUT') {
    body = parseBody(req)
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
