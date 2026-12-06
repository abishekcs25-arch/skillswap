// Cloud Computing answer-key checks: each numeric answer is recomputed, and the
// rehashing question is checked by simulation over 100,000 keys.
const js = (key, option, src) => ({ key, lang: 'js', option, src })

export const checks = [
  js('cloud-computing-b-17', 'About 8.76 hours', `console.log('About ' + (365 * 24 * 0.001).toFixed(2) + ' hours')`),
  js('cloud-computing-i-01', '256', `console.log(String(2 ** (32 - 24)))`),
  js('cloud-computing-i-02', '64', `console.log(String(2 ** (32 - 26)))`),
  js('cloud-computing-i-05', 'About 99.8%', `console.log('About ' + (0.999 * 0.999 * 100).toFixed(1) + '%')`),
  js('cloud-computing-i-06', '99.99%', `console.log(+((1 - 0.01 * 0.01) * 100).toFixed(4) + '%')`),
  js('cloud-computing-i-17', '100,000', `console.log((1_000_000 * 0.2 * (512 / 1024)).toLocaleString('en-US'))`),
  js('cloud-computing-a-05', '8 seconds', `const waits = [1]; while (waits.length < 4) waits.push(waits.at(-1) * 2); console.log(waits[3] + ' seconds')`),
  js('cloud-computing-a-08', '5', `console.log(String(Math.ceil(3 * 90 / 60)))`),
  js('cloud-computing-a-13', '50', `console.log(String(100 * 0.5))`),
  js('cloud-computing-a-18', 'About 80%', `let moved = 0; const n = 100000
for (let k = 0; k < n; k++) { const h = Math.imul(k ^ 0x9e3779b9, 2654435761) >>> 0; if (h % 4 !== h % 5) moved++ }
console.log('About ' + Math.round(moved / n * 10) * 10 + '%')`),
]
