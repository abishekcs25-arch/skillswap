// DSA answer-key checks: each program computes the answer independently and prints it.
const js = (key, option, src) => ({ key, lang: 'js', option, src })

export const checks = [
  js('dsa-b-03', '1', `const q = []; q.push(1, 2, 3); console.log(q.shift())`),
  js('dsa-b-04', '8 2 5', `const s = [], out = []; s.push(5); s.push(8); out.push(s.pop()); s.push(2); out.push(s.pop()); out.push(s.pop()); console.log(out.join(' '))`),
  js('dsa-b-07', '20', `let lo = 0, hi = 999999, worst = 0
// Worst case over every target position, plus absent values, for a standard binary search.
for (let t = -1; t <= 1000000; t += 1) {
  let l = lo, h = hi, c = 0
  while (l <= h) { const m = (l + h) >> 1; c++; if (m === t) break; if (m < t) l = m + 1; else h = m - 1 }
  if (c > worst) worst = c
}
console.log(String(worst))`),
  js('dsa-b-08', '15', `const h = 3; let n = 0; for (let k = 0; k <= h; k++) n += 2 ** k; console.log(String(n))`),

  js('dsa-i-01', '26', `const st = []
for (const t of '6 2 3 + * 4 -'.split(' ')) {
  if (/\\d/.test(t)) st.push(Number(t)); else { const b = st.pop(), a = st.pop(); st.push(t === '+' ? a + b : t === '-' ? a - b : t === '*' ? a * b : a / b) }
}
console.log(String(st.pop()))`),
  js('dsa-i-02', '50 30 20 40 70 60 80', `let root = null
const ins = (n, k) => !n ? { k, l: null, r: null } : (k < n.k ? (n.l = ins(n.l, k)) : (n.r = ins(n.r, k)), n)
for (const k of [50, 30, 70, 20, 40, 60, 80]) root = ins(root, k)
const pre = (n, o) => { if (n) { o.push(n.k); pre(n.l, o); pre(n.r, o) } return o }
console.log(pre(root, []).join(' '))`),
  js('dsa-i-03', 'D E B F C A', `const build = (pre, ino) => { if (!pre.length) return null; const r = pre[0], i = ino.indexOf(r)
  return { k: r, l: build(pre.slice(1, i + 1), ino.slice(0, i)), r: build(pre.slice(i + 1), ino.slice(i + 1)) } }
const t = build('ABDECF'.split(''), 'DBEAFC'.split(''))
const post = (n, o) => { if (n) { post(n.l, o); post(n.r, o); o.push(n.k) } return o }
console.log(post(t, []).join(' '))`),
  js('dsa-i-04', '[40, 30, 15, 10, 20]', `const h = []
for (const v of [10, 20, 15, 30, 40]) { h.push(v); let i = h.length - 1
  while (i > 0) { const p = (i - 1) >> 1; if (h[p] >= h[i]) break; [h[p], h[i]] = [h[i], h[p]]; i = p } }
console.log('[' + h.join(', ') + ']')`),
  js('dsa-i-05', '3', `const t = Array(7).fill(null), where = {}
for (const k of [15, 22, 8]) { let i = k % 7; while (t[i] !== null) i = (i + 1) % 7; t[i] = k; where[k] = i }
console.log(String(where[8]))`),
  js('dsa-i-09', 'A B D F C E', `const g = { A: ['B', 'C'], B: ['D'], C: ['D', 'E'], D: ['F'], E: ['F'], F: [] }
const seen = new Set(), order = []
const dfs = (v) => { seen.add(v); order.push(v); for (const w of g[v]) if (!seen.has(w)) dfs(w) }
dfs('A'); console.log(order.join(' '))`),
  js('dsa-i-11', 'A C B D', `const edges = [['A', 'B'], ['A', 'C'], ['B', 'D'], ['C', 'D']]
const options = ['A C B D', 'B A C D', 'A D B C', 'C A B D']
const valid = options.filter((o) => { const pos = Object.fromEntries(o.split(' ').map((v, i) => [v, i])); return edges.every(([u, v]) => pos[u] < pos[v]) })
console.log(valid.join(' | '))`),
  js('dsa-i-13', '4', `const a = 'ABCBDAB', b = 'BDCABA', d = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0))
for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1])
console.log(String(d[a.length][b.length]))`),
  js('dsa-i-14', '2', `const coins = [1, 3, 4], best = [0]
for (let x = 1; x <= 6; x++) best[x] = Math.min(...coins.filter((c) => c <= x).map((c) => best[x - c] + 1))
console.log(String(best[6]))`),

  js('dsa-a-01', '20 10 28 25 30', `const h = (n) => (n ? n.h : 0), upd = (n) => ((n.h = 1 + Math.max(h(n.l), h(n.r))), n)
const rotR = (y) => { const x = y.l; y.l = x.r; x.r = y; upd(y); return upd(x) }
const rotL = (x) => { const y = x.r; x.r = y.l; y.l = x; upd(x); return upd(y) }
const ins = (n, k) => {
  if (!n) return { k, l: null, r: null, h: 1 }
  if (k < n.k) n.l = ins(n.l, k); else n.r = ins(n.r, k)
  upd(n); const bf = h(n.l) - h(n.r)
  if (bf > 1 && k < n.l.k) return rotR(n)
  if (bf < -1 && k > n.r.k) return rotL(n)
  if (bf > 1) { n.l = rotL(n.l); return rotR(n) }
  if (bf < -1) { n.r = rotR(n.r); return rotL(n) }
  return n
}
let root = null; for (const k of [10, 20, 30, 25, 28]) root = ins(root, k)
const q = [root], out = []; while (q.length) { const n = q.shift(); out.push(n.k); if (n.l) q.push(n.l); if (n.r) q.push(n.r) }
console.log(out.join(' '))`),
  js('dsa-a-02', '4', `const E = [['A', 'B', 4], ['A', 'C', 1], ['C', 'B', 2], ['B', 'D', 1], ['C', 'D', 5]]
const d = { A: 0, B: Infinity, C: Infinity, D: Infinity }, done = new Set()
while (done.size < 4) { const u = Object.keys(d).filter((v) => !done.has(v)).sort((a, b) => d[a] - d[b])[0]; done.add(u)
  for (const [x, y, w] of E) if (x === u && d[u] + w < d[y]) d[y] = d[u] + w }
console.log(String(d.D))`),
  js('dsa-a-08', '9', `const items = [[1, 1], [3, 4], [4, 5], [5, 7]], W = 7, dp = Array(W + 1).fill(0)
for (const [w, v] of items) for (let c = W; c >= w; c--) dp[c] = Math.max(dp[c], dp[c - w] + v)
console.log(String(dp[W]))`),
  js('dsa-a-09', '3', `const a = 'kitten', b = 'sitting', d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
for (let j = 0; j <= b.length; j++) d[0][j] = j
for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
console.log(String(d[a.length][b.length]))`),
  js('dsa-a-10', '13', `const E = [['A', 'B', 1], ['B', 'C', 2], ['A', 'C', 3], ['C', 'D', 4], ['B', 'D', 5], ['D', 'E', 6], ['C', 'E', 7]].sort((x, y) => x[2] - y[2])
const p = {}; const f = (x) => (p[x] ??= x) === x ? x : (p[x] = f(p[x]))
let total = 0; for (const [u, v, w] of E) { const a = f(u), b = f(v); if (a !== b) { p[a] = b; total += w } }
console.log(String(total))`),
  js('dsa-a-14', '3', `const a = [2, 4, 1, 3, 5]; let c = 0
for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i] > a[j]) c++
console.log(String(c))`),
  js('dsa-a-15', '14', `const shapes = (n) => { if (n <= 1) return 1; let s = 0; for (let r = 0; r < n; r++) s += shapes(r) * shapes(n - 1 - r); return s }
// Cross-check by brute force: build BSTs from all 24 insertion orders of 1..4 and count distinct shapes.
const perms = (xs) => xs.length ? xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p])) : [[]]
const ins = (n, k) => !n ? { k } : (k < n.k ? { ...n, l: ins(n.l, k) } : { ...n, r: ins(n.r, k) })
const shape = (n) => (n ? "(" + shape(n.l) + n.k + shape(n.r) + ")" : ".")
const distinct = new Set(perms([1, 2, 3, 4]).map((p) => shape(p.reduce(ins, undefined))))
console.log(shapes(4) === distinct.size ? String(distinct.size) : 'mismatch')`),
  js('dsa-a-18', '3', `const g = { 1: [2], 2: [3], 3: [1, 4], 4: [5], 5: [4], 6: [5] }
const reach = (s) => { const seen = new Set([s]), st = [s]; while (st.length) for (const w of g[st.pop()]) if (!seen.has(w)) { seen.add(w); st.push(w) } return seen }
const R = Object.fromEntries(Object.keys(g).map((v) => [v, reach(Number(v))]))
const comps = new Set(Object.keys(g).map((v) => Object.keys(g).filter((u) => R[v].has(Number(u)) && R[u].has(Number(v))).join(',')))
console.log(String(comps.size))`),
  js('dsa-a-20', '4', `const a = [10, 9, 2, 5, 3, 7, 101, 18], L = a.map(() => 1)
for (let i = 0; i < a.length; i++) for (let j = 0; j < i; j++) if (a[j] < a[i]) L[i] = Math.max(L[i], L[j] + 1)
console.log(String(Math.max(...L)))`),
]
