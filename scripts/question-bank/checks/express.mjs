// Express answer-key checks. The app code shown in each question is run with Express 5,
// started on a random port, and exercised with real HTTP requests through fetch.
// Needs express: set CHECK_NODE_PATH to a node_modules folder that has it.
const APP = "const express = require('express')\nconst app = express()\n"
/** Starts the app, runs `steps` (which can await call(path, init)), then exits. */
const SERVE = (steps) => `
;(async () => {
  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  const base = 'http://127.0.0.1:' + server.address().port
  const call = async (p, init = {}) => {
    const r = await fetch(base + p, { redirect: 'manual', ...init })
    return { status: r.status, body: await r.text(), headers: r.headers }
  }
  ${steps}
  process.exit(0)
})()
`
const NEEDS = ['express']
const body = (p, init = '{}') => `console.log((await call(${JSON.stringify(p)}, ${init})).body)`
const status = (p, init = '{}') => `console.log((await call(${JSON.stringify(p)}, ${init})).status)`
const both = (p) => `{ const r = await call(${JSON.stringify(p)}); console.log(r.status + ' ' + r.body) }`
const JSON_POST = (data) => `{ method: 'POST', headers: { 'content-type': 'application/json' }, body: ${JSON.stringify(JSON.stringify(data))} }`
/** Runs the code shown in the question. */
const shown = (key, steps, extra) => ({ key, lang: 'node', needs: NEEDS, suffix: SERVE(steps), ...extra })
/** Runs code written here, for questions that show no code. */
const own = (key, code, steps, extra) => ({ key, lang: 'node', needs: NEEDS, src: APP + code + SERVE(steps), ...extra })

export const checks = [
  shown('express-b-02', body('/hello'), { option: 'Hi' }),
  shown('express-b-03', body('/users/42'), { option: 'User 42' }),
  shown('express-b-04', body('/search?q=shoes'), { option: 'shoes' }),
  own('express-b-05', "app.get('/', (req, res) => res.json({ ok: true }))",
    "console.log((await call('/')).headers.get('content-type').split(';')[0])", { option: 'application/json' }),
  shown('express-b-08', status('/missing'), { option: '404' }),
  shown('express-b-09', body('/'), { option: 'A' }),
  shown('express-b-15', body('/api/items'), { option: 'items' }),
  shown('express-b-17', body('/users', JSON_POST({ name: 'Asha' })), { option: 'undefined' }),
  shown('express-b-18', status('/old'), { option: '302' }),
  own('express-b-20', "app.get('/', (req, res) => res.status(404).send('Not found'))", both('/'), { expect: '404 Not found' }),

  shown('express-i-03', both('/fail'), { expect: '500 boom' }),
  shown('express-i-04', both('/data'), { expect: '503 db down' }),
  own('express-i-05', "app.get('/', (req, res) => {\n  res.send('a')\n  try { res.json({ b: 1 }) } catch (e) { console.log(e.message) }\n})",
    "await call('/')", { expect: 'Cannot set headers after they are sent to the client' }),
  shown('express-i-06', "const s = []\nfor (const p of ['/api', '/api/users', '/apiary']) s.push((await call(p)).status)\nconsole.log(s.join(' '))", { expect: '200 200 404' }),
  shown('express-i-07', body('/api/items'), { option: '/api /items' }),
  shown('express-i-09', body('/posts/7/comments/3'), { option: '{"postId":"7","commentId":"3"}' }),
  shown('express-i-10', body('/files/docs/a.txt'), { option: '["docs","a.txt"]' }),
  shown('express-i-17', body('/echo', JSON_POST({ a: 1 })), { option: 'undefined' }),
  shown('express-i-18', body('/items?page=2'), { option: 'string' }),
  { key: 'express-i-19', lang: 'js', option: '20', src: 'const page = 3, limit = 10\nconsole.log(String((page - 1) * limit))' },

  shown('express-a-01', "console.log((await call('/user')).body + ' ' + (await call('/user/7')).body)", { expect: 'none 7' }),
  // fetch() adds Cache-Control: no-cache to conditional requests (Fetch standard), and Express
  // rightly never answers 304 to no-cache. Browsers revalidating from cache do not send it,
  // so use node:http to send exactly the If-None-Match header the question describes.
  ...[['', '304'], ["'cache-control': 'no-cache', ", '200']].map(([extra, code]) => shown('express-a-10', `
const raw = (headers) => new Promise((resolve) => {
  require('node:http').get(base + '/data', { headers }, (r) => { r.resume(); r.on('end', () => resolve(r)) })
})
const etag = (await raw({})).headers.etag
console.log((await raw({ ${extra}'if-none-match': etag })).statusCode)`, code === '304' ? { option: '304' } : { expect: '200' })),
  shown('express-a-11', "const r = await call('/fail')\nconsole.log(r.status + ' ' + (r.body === 'custom'))", { expect: '500 false' }),
  shown('express-a-12', body('/x'), { option: 'B' }),
  shown('express-a-13', body('/'), { option: 'handled: stop' }),
  own('express-a-15', "app.use(express.json())\napp.post('/', (req, res) => res.send('ok'))",
    "const big = JSON.stringify({ s: 'x'.repeat(200 * 1024) })\nconsole.log((await call('/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: big })).status)",
    { expect: '413' }),
  shown('express-a-19', body('/?a[b]=1'), { option: '{"a[b]":"1"}' }),
]
