// Operating Systems answer-key checks: small simulations that compute each answer.
const js = (key, option, src) => ({ key, lang: 'js', option, src: SIM + src })

const SIM = `
const REF = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1]
const faults = (refs, n, pick) => { const mem = []; let f = 0
  refs.forEach((p, t) => { if (mem.some((m) => m.p === p)) { mem.find((m) => m.p === p).used = t; return }
    f++; if (mem.length < n) { mem.push({ p, in: t, used: t }); return }
    mem.splice(pick(mem, refs, t), 1, { p, in: t, used: t }) })
  return f }
const fifo = (mem) => mem.indexOf(mem.reduce((a, b) => (b.in < a.in ? b : a)))
const lru = (mem) => mem.indexOf(mem.reduce((a, b) => (b.used < a.used ? b : a)))
const opt = (mem, refs, t) => { const next = (p) => { const i = refs.indexOf(p, t + 1); return i < 0 ? Infinity : i }
  return mem.indexOf(mem.reduce((a, b) => (next(b.p) > next(a.p) ? b : a))) }
// Preemptive/non-preemptive scheduler on unit time steps. procs: [name, arrival, burst]
const schedule = (procs, choose, quantum = Infinity) => { const left = Object.fromEntries(procs.map(([n, , b]) => [n, b]))
  const done = {}, queue = []; let t = 0, cur = null, slice = 0
  const arrive = (time) => procs.filter(([, a]) => a === time).forEach(([n]) => queue.push(n))
  arrive(0)
  while (Object.keys(done).length < procs.length) {
    if (cur === null || slice === quantum || choose.preempt) { if (cur !== null && left[cur] > 0) queue.push(cur); cur = queue.length ? choose(queue, left) : null; if (cur !== null) queue.splice(queue.indexOf(cur), 1); slice = 0 }
    t++; if (cur !== null) { left[cur]--; slice++; if (left[cur] === 0) { done[cur] = t; cur = null } }
    arrive(t) }
  return procs.reduce((s, [n, a, b]) => s + (done[n] - a - b), 0) / procs.length }
const first = (q) => q[0]
const shortest = (q, left) => q.reduce((a, b) => (left[b] < left[a] ? b : a))
`

export const checks = [
  js('operating-systems-b-04', '17', `console.log(String(schedule([['P1', 0, 24], ['P2', 0, 3], ['P3', 0, 3]], first)))`),

  js('operating-systems-i-01', '7', `console.log(String(schedule([['P1', 0, 6], ['P2', 0, 8], ['P3', 0, 7], ['P4', 0, 3]], shortest)))`),
  js('operating-systems-i-02', '6.5', `const srtf = (q, left) => shortest(q, left); srtf.preempt = true
console.log(String(schedule([['P1', 0, 8], ['P2', 1, 4], ['P3', 2, 9], ['P4', 3, 5]], srtf)))`),
  js('operating-systems-i-03', '5.67', `console.log(schedule([['P1', 0, 24], ['P2', 0, 3], ['P3', 0, 3]], first, 4).toFixed(2))`),
  js('operating-systems-i-04', '15', `console.log(String(faults(REF, 3, fifo)))`),
  js('operating-systems-i-05', '12', `console.log(String(faults(REF, 3, lru)))`),
  js('operating-systems-i-06', 'FIFO', `const s = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5]
console.log(faults(s, 4, fifo) > faults(s, 3, fifo) && faults(s, 4, lru) <= faults(s, 3, lru) ? 'FIFO' : 'no anomaly')`),
  js('operating-systems-i-07', 'The state is safe; for example P1, P3, P4, P0, P2 can finish in that order', `
const alloc = { P0: [0, 1, 0], P1: [2, 0, 0], P2: [3, 0, 2], P3: [2, 1, 1], P4: [0, 0, 2] }
const max = { P0: [7, 5, 3], P1: [3, 2, 2], P2: [9, 0, 2], P3: [2, 2, 2], P4: [4, 3, 3] }
const ok = (order) => { let avail = [3, 3, 2]
  for (const p of order) { const need = max[p].map((m, i) => m - alloc[p][i]); if (need.some((x, i) => x > avail[i])) return false; avail = avail.map((a, i) => a + alloc[p][i]) }
  return true }
console.log(ok(['P1', 'P3', 'P4', 'P0', 'P2']) && !ok(['P0', 'P1', 'P2', 'P3', 'P4']) ? 'The state is safe; for example P1, P3, P4, P0, P2 can finish in that order' : 'check failed')`),
  js('operating-systems-i-08', '140 ns', `console.log(0.8 * (20 + 100) + 0.2 * (20 + 100 + 100) + ' ns')`),
  js('operating-systems-i-09', '4 MB', `console.log((2 ** (32 - 12)) * 4 / 2 ** 20 + ' MB')`),
  js('operating-systems-i-10', 'Page 3, offset 13', `console.log('Page ' + Math.floor(3085 / 1024) + ', offset ' + (3085 % 1024))`),
  js('operating-systems-i-15', '236 cylinders', `let head = 53, total = 0, q = [98, 183, 37, 122, 14, 124, 65, 67]
while (q.length) { const n = q.reduce((a, b) => (Math.abs(b - head) < Math.abs(a - head) ? b : a)); total += Math.abs(n - head); head = n; q.splice(q.indexOf(n), 1) }
console.log(total + ' cylinders')`),
  js('operating-systems-i-17', '426 KB', `const holes = [100, 500, 200, 300, 600], failed = []
for (const r of [212, 417, 112, 426]) { const i = holes.findIndex((h) => h >= r); if (i < 0) failed.push(r); else holes[i] -= r }
const best = [100, 500, 200, 300, 600]; let bestFail = 0
for (const r of [212, 417, 112, 426]) { let bi = -1; best.forEach((h, i) => { if (h >= r && (bi < 0 || h < best[bi])) bi = i }); if (bi < 0) bestFail++; else best[bi] -= r }
console.log(failed.length === 1 && bestFail === 0 ? failed[0] + ' KB' : 'check failed')`),

  js('operating-systems-a-02', '8', `let s = 10; for (let i = 0; i < 6; i++) s--; for (let i = 0; i < 4; i++) s++; console.log(String(s))`),
  js('operating-systems-a-03', '10', `// Deadlock is possible iff every process can be stuck holding max-1 units with none free.
const n = 3, max = 4; let r = 1; while (r <= n * (max - 1)) r++; console.log(String(r))`),
  js('operating-systems-a-04', '9', `console.log(String(faults(REF, 3, opt)))`),
  js('operating-systems-a-12', '299 cylinders', `const q = [98, 183, 37, 122, 14, 124, 65, 67], up = q.filter((c) => c >= 53).sort((a, b) => a - b), down = q.filter((c) => c < 53).sort((a, b) => b - a)
let head = 53, total = 0; for (const c of [...up, ...down]) { total += Math.abs(c - head); head = c }
console.log(total + ' cylinders')`),
  js('operating-systems-a-13', 'About 8.2 µs', `const ns = 0.999 * 200 + 0.001 * 8e6; console.log('About ' + (ns / 1000).toFixed(1) + ' µs')`),
  js('operating-systems-a-18', '266 KB', `console.log(10 + 1024 / 4 + ' KB')`),
  js('operating-systems-a-19', 'P3', `const p = { P1: [10, 5], P2: [9, 3], P3: [4, 1], P4: [20, 20] }
console.log(Object.entries(p).sort((a, b) => (b[1][0] + b[1][1]) / b[1][1] - (a[1][0] + a[1][1]) / a[1][1])[0][0])`),
]
