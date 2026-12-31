import express from 'express'
import { readFileSync } from 'node:fs'
import { request } from './api.mjs'
import { createMongoStore, createSqliteStore } from './store.mjs'
const app = express()
const dev = process.argv.includes('--dev')
const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI
app.locals.store = mongoUri
  ? await createMongoStore(mongoUri)
  : await createSqliteStore('data/plans.sqlite', readFileSync('drizzle/0000_plans.sql', 'utf8'))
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
