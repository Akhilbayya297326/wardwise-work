import express from 'express'
import { mkdirSync, readFileSync } from 'node:fs'
import { request, readSql, writeSql } from './api.mjs'
const app = express()
const dev = process.argv.includes('--dev')
if (process.env.MONGODB_URI) {
  const { MongoClient } = await import('mongodb')
  const client = await new MongoClient(process.env.MONGODB_URI).connect()
  const plans = client.db('wardwise').collection('plans')
  app.locals.store = {
    read: (id) => plans.findOne({ _id: id }),
    async write(id, payload, revision) {
      try {
        const doc = await plans.findOneAndUpdate(
          { _id: id, revision },
          { $set: { payload }, $inc: { revision: 1 } },
          { upsert: revision === 0, returnDocument: 'after' },
        )
        return doc?.revision
      } catch (e) {
        if (e.code !== 11000) throw e
      }
    },
  }
} else {
  const { DatabaseSync } = await import('node:sqlite')
  mkdirSync('data', { recursive: true })
  const db = new DatabaseSync('data/plans.sqlite')
  if (!db.prepare("SELECT name FROM sqlite_master WHERE name='plans'").get())
    db.exec(readFileSync('drizzle/0000_plans.sql', 'utf8'))
  app.locals.store = {
    read: (id) => db.prepare(readSql).get(id),
    write: (id, payload, revision) => db.prepare(writeSql).get(id, payload, revision)?.revision,
  }
}
app.disable('x-powered-by')
app.use(express.json({ limit: '80kb' }))
app.all('/api/plan/:key', async (req, res) => {
  const [status, data] = await request(app.locals.store, req.params.key, req.method, req.body)
  res.set('Cache-Control', 'no-store').status(status).json(data)
})
if (dev) {
  const { createServer } = await import('vite')
  const vite = await createServer({ server: { middlewareMode: true } })
  app.use(vite.middlewares)
} else app.use(express.static('dist/client'))
const port = Number(process.env.PORT || 4173)
app.listen(port, process.env.HOST || '127.0.0.1', () => console.log('Local: http://127.0.0.1:' + port + '/'))
