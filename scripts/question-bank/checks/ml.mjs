// Machine Learning answer-key checks: each numeric answer is computed from first principles.
const js = (key, option, src) => ({ key, lang: 'js', option, src: MATH + src })
const MATH = `
const H = (...counts) => { const n = counts.reduce((a, b) => a + b, 0); return -counts.filter((c) => c).reduce((s, c) => s + (c / n) * Math.log2(c / n), 0) }
const pct = (x) => Math.round(x * 100) + '%'
`

export const checks = [
  js('ml-b-06', '75%', `console.log(pct(90 / 120))`),
  js('ml-b-08', '14', `console.log(String(3 * 4 + 2))`),
  js('ml-b-09', 'B', `const pts = [[1, 'A'], [2, 'A'], [4, 'B'], [6, 'B'], [9, 'A']]
const near = pts.map(([x, c]) => [Math.abs(x - 5), c]).sort((a, b) => a[0] - b[0]).slice(0, 3)
const votes = {}; for (const [, c] of near) votes[c] = (votes[c] ?? 0) + 1
console.log(Object.entries(votes).sort((a, b) => b[1] - a[1])[0][0])`),
  js('ml-b-18', '2.5', `const p = [2, 4], y = [3, 6]; console.log(String(p.reduce((s, v, i) => s + (v - y[i]) ** 2, 0) / p.length))`),

  js('ml-i-01', 'Precision 0.80, recall 0.67', `const tp = 40, fp = 10, fn = 20
console.log('Precision ' + (tp / (tp + fp)).toFixed(2) + ', recall ' + (tp / (tp + fn)).toFixed(2))`),
  js('ml-i-02', '0.73', `const p = 0.8, r = 2 / 3; console.log((2 * p * r / (p + r)).toFixed(2))`),
  js('ml-i-07', '1.6', `console.log(String(+(2.0 - 0.1 * 4.0).toFixed(10)))`),
  js('ml-i-09', '1 bit', `console.log(H(4, 4) + ' bit')`),
  js('ml-i-10', 'About 0.19 bits', `const gain = H(4, 4) - (4 / 8) * H(3, 1) - (4 / 8) * H(1, 3); console.log('About ' + gain.toFixed(2) + ' bits')`),
  js('ml-i-11', '1.5 and 11', `const xs = [1, 2, 10, 12], cs = [1, 10], groups = [[], []]
for (const x of xs) groups[Math.abs(x - cs[0]) <= Math.abs(x - cs[1]) ? 0 : 1].push(x)
const mean = (g) => g.reduce((a, b) => a + b, 0) / g.length
console.log(mean(groups[0]) + ' and ' + mean(groups[1]))`),
  js('ml-i-14', '2', `console.log(String((70 - 60) / 5))`),
  js('ml-i-16', '0.5', `console.log(String(1 / (1 + Math.exp(-0))))`),

  js('ml-a-02', '0.8', `const num = 0.6 * 0.4, den = num + 0.1 * 0.6; console.log(String(+(num / den).toFixed(10)))`),
  js('ml-a-08', '1.5', `const pts = [[1, 2], [2, 4], [3, 5]], mx = 2, my = 11 / 3
const num = pts.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0), den = pts.reduce((s, [x]) => s + (x - mx) ** 2, 0)
console.log(String(+(num / den).toFixed(10)))`),
  js('ml-a-11', '0.75', `const pos = [0.9, 0.6], neg = [0.7, 0.2]; let wins = 0
for (const p of pos) for (const n of neg) wins += p > n ? 1 : p === n ? 0.5 : 0
console.log(String(wins / (pos.length * neg.length)))`),
  js('ml-a-12', 'About 0.67', `const z = [2, 1, 0].map(Math.exp), s = z.reduce((a, b) => a + b, 0); console.log('About ' + (Math.max(...z) / s).toFixed(2))`),
  js('ml-a-13', 'About 1.39', `console.log('About ' + (-Math.log(0.25)).toFixed(2))`),
]
