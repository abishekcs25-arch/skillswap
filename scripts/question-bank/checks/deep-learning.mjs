// Deep Learning answer-key checks: every numeric answer is computed from first principles.
const js = (key, option, src) => ({ key, lang: 'js', option, src: HELPERS + src })
const HELPERS = `
const convOut = (w, k, s = 1, p = 0) => Math.floor((w - k + 2 * p) / s) + 1
const softmax = (xs) => { const e = xs.map(Math.exp), t = e.reduce((a, b) => a + b, 0); return e.map((v) => v / t) }
const fmt = (n) => n.toLocaleString('en-US')
`

export const checks = [
  js('deep-learning-b-02', '0 and 2', `const relu = (x) => Math.max(0, x); console.log(relu(-3) + ' and ' + relu(2))`),
  js('deep-learning-b-12', '55', `console.log(String(5 * (10 + 1)))`),
  js('deep-learning-b-14', '14 × 14', `const o = convOut(28, 2, 2); console.log(o + ' × ' + o)`),
  js('deep-learning-b-15', '3', `console.log(String(Math.max(1, 3, 2, 0)))`),

  js('deep-learning-i-01', '28 × 28', `const o = convOut(32, 5); console.log(o + ' × ' + o)`),
  js('deep-learning-i-02', '32 × 32', `const o = convOut(64, 3, 2, 1); console.log(o + ' × ' + o)`),
  js('deep-learning-i-03', '448', `console.log(String(16 * (3 * 3 * 3 + 1)))`),
  js('deep-learning-i-04', '0.25', `const s = (x) => 1 / (1 + Math.exp(-x)), d = (x) => s(x) * (1 - s(x))
let best = 0; for (let x = -10; x <= 10; x += 0.001) best = Math.max(best, d(x))
console.log(String(+best.toFixed(6)))`),
  js('deep-learning-i-08', '2.8', `console.log(String(+(0.9 * 2 + 1).toFixed(10)))`),
  js('deep-learning-i-09', '6', `const p = 0.5; console.log(String(3 / (1 - p)))`),
  js('deep-learning-i-15', '3,000,000', `console.log(fmt(10000 * 300))`),
  js('deep-learning-i-17', 'About 0.69', `console.log('About ' + (-Math.log(0.5)).toFixed(2))`),
  js('deep-learning-i-18', '5 × 5', `let rf = 1; for (const k of [3, 3]) rf += k - 1; console.log(rf + ' × ' + rf)`),

  js('deep-learning-a-01', '8', `console.log(String(Math.sqrt(64)))`),
  js('deep-learning-a-08', '0.73', `const q = [1, 0], ks = [[1, 0], [0, 1]]
const w = softmax(ks.map((k) => k[0] * q[0] + k[1] * q[1])); console.log(w[0].toFixed(2))`),
  js('deep-learning-a-09', '[0.6, 0.8]', `const g = [3, 4], n = Math.hypot(...g), m = 1
console.log('[' + g.map((v) => +(v * Math.min(1, m / n)).toFixed(10)).join(', ') + ']')`),
  js('deep-learning-a-12', '1,048,576', `console.log(fmt(4 * 512 * 512))`),
  js('deep-learning-a-18', '2,336', `console.log(fmt(3 * 3 * 32 + 32 * 64))`),
  { ...js('deep-learning-a-18', undefined, `console.log(fmt(3 * 3 * 32 * 64))`), expect: '18,432' },
  js('deep-learning-a-20', '0.92', `const eps = 0.1, k = 5; console.log(String(+((1 - eps) + eps / k).toFixed(10)))`),
]
