import { build } from 'esbuild'
import { readdirSync, readFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { extname } from 'node:path'
const files = {}
for (const f of readdirSync('dist/client', { recursive: true })) {
  const type = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.woff2': 'font/woff2',
    '.svg': 'image/svg+xml',
  }[extname(f)]
  if (type)
    files['/' + f.replaceAll('\\', '/')] = [
      type,
      readFileSync('dist/client/' + f, type === 'font/woff2' ? 'base64' : 'utf8'),
    ]
}
mkdirSync('dist/.openai', { recursive: true })
copyFileSync('.openai/hosting.json', 'dist/.openai/hosting.json')
await build({
  entryPoints: ['worker.mjs'],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  outfile: 'dist/server/index.js',
  define: { STATIC_FILES: JSON.stringify(files) },
})
