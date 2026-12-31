import { request, readSql, writeSql } from './api.mjs'
const assets = STATIC_FILES
export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname
    if (path.startsWith('/api/plan/')) {
      const store = {
        read: (key) => env.DB.prepare(readSql).bind(key).first(),
        write: async (key, payload, rev) =>
          (await env.DB.prepare(writeSql).bind(key, payload, rev).first())?.revision,
      }
      let body
      if (req.method === 'PUT') {
        const json = await req.text()
        if (json.length > 40050) return new Response(null, { status: 413 })
        try {
          body = JSON.parse(json)
        } catch {
          return new Response(null, { status: 400 })
        }
      }
      const [status, data] = await request(store, path.slice(10), req.method, body)
      return Response.json(data, { status, headers: { 'cache-control': 'no-store' } })
    }
    const file = assets[path === '/' ? '/index.html' : path]
    if (!file) return new Response('Not found', { status: 404 })
    const [type, data] = file
    return new Response(type === 'font/woff2' ? Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) : data, {
      headers: {
        'content-type': type,
        'cache-control': path.startsWith('/assets/') ? 'public,max-age=31536000,immutable' : 'no-cache',
        'referrer-policy': 'no-referrer',
      },
    })
  },
}
