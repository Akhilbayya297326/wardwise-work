import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { readSql, writeSql } from './api.mjs'

const mongoPromises = (globalThis.__wardwiseMongoPromises ??= new Map())

/**
 * Create a MongoDB-backed plan store, reusing cached client promises across warm invocations.
 */
export async function createMongoStore(uri) {
  let clientPromise = mongoPromises.get(uri)
  if (!clientPromise) {
    const { MongoClient } = await import('mongodb')
    clientPromise = new MongoClient(uri).connect().catch((err) => {
      mongoPromises.delete(uri)
      throw err
    })
    mongoPromises.set(uri, clientPromise)
  }
  const client = await clientPromise
  const plans = client.db('wardwise').collection('plans')
  return {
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
}

const sqliteStores = (globalThis.__wardwiseSqliteStores ??= new Map())

/**
 * Create a SQLite-backed plan store using Node's built-in sqlite module.
 */
export async function createSqliteStore(dbPath, schemaSql) {
  let store = sqliteStores.get(dbPath)
  if (store) return store
  const { DatabaseSync } = await import('node:sqlite')
  mkdirSync(dirname(dbPath), { recursive: true })
  const db = new DatabaseSync(dbPath)
  if (!db.prepare("SELECT name FROM sqlite_master WHERE name='plans'").get()) db.exec(schemaSql)
  const readStmt = db.prepare(readSql)
  const writeStmt = db.prepare(writeSql)
  store = {
    read: (id) => readStmt.get(id),
    write: (id, payload, revision) => writeStmt.get(id, payload, revision)?.revision,
  }
  sqliteStores.set(dbPath, store)
  return store
}
