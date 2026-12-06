// AR/VR answer-key checks: frame budgets, display density and the 3D maths (vectors,
// interpolation and quaternion rotation) are recomputed from first principles.
const QUAT = `
const deg = Math.PI / 180
const axisAngle = ([x, y, z], a) => { const s = Math.sin(a * deg / 2); return [x * s, y * s, z * s, Math.cos(a * deg / 2)] }
const mul = ([ax, ay, az, aw], [bx, by, bz, bw]) => [
  aw * bx + ax * bw + ay * bz - az * by,
  aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw,
  aw * bw - ax * bx - ay * by - az * bz,
]
const rotate = (q, [x, y, z]) => { const [qx, qy, qz, qw] = q; const p = mul(mul(q, [x, y, z, 0]), [-qx, -qy, -qz, qw]); return p.slice(0, 3) }
const fmt = (v) => '(' + v.map((n) => Math.round(n * 1e9) / 1e9 + 0).join(', ') + ')'
`
const js = (key, option, src, extra = {}) => ({ key, lang: 'js', option, src: QUAT + src, ...extra })

export const checks = [
  js('ar-vr-b-05', 'About 11.1 ms', `console.log('About ' + (1000 / 90).toFixed(1) + ' ms')`),

  js('ar-vr-i-01', 'About 0.022 m', `console.log('About ' + (2 / 90).toFixed(3) + ' m')`),
  js('ar-vr-i-09', '20', `console.log(String(2000 / 100))`),
  js('ar-vr-i-10', 'About 37°', `const a = [0, 0, 1], b = [0.6, 0, 0.8], dot = a.reduce((s, v, i) => s + v * b[i], 0)
console.log('About ' + Math.round(Math.acos(dot) / deg) + '°')`),
  js('ar-vr-i-11', '5', `console.log(String(Math.hypot(4 - 1, 6 - 2, 3 - 3)))`),
  js('ar-vr-i-12', '2.5', `const lerp = (a, b, t) => a + (b - a) * t; console.log(String(lerp(0, 10, 0.25)))`),

  // The two multiplication orders rotate forward (+Z) to different places: not commutative.
  js('ar-vr-a-03', undefined, `const y90 = axisAngle([0, 1, 0], 90), x90 = axisAngle([1, 0, 0], 90)
const v = [0, 0, 1]
console.log(fmt(rotate(mul(y90, x90), v)) + ' vs ' + fmt(rotate(mul(x90, y90), v)))`, { expect: '(0, -1, 0) vs (1, 0, 0)' }),
  js('ar-vr-a-04', '(0, 0, -1)', `console.log(fmt(rotate(axisAngle([0, 1, 0], 90), [1, 0, 0])))`),
  // Supporting fact from the explanation: a 90° yaw turns forward (+Z) into right (+X).
  js('ar-vr-a-04', undefined, `console.log(fmt(rotate(axisAngle([0, 1, 0], 90), [0, 0, 1])))`, { expect: '(1, 0, 0)' }),
  js('ar-vr-a-06', 'About 8.3 ms', `console.log('About ' + (1000 / 120).toFixed(1) + ' ms')`),
]
