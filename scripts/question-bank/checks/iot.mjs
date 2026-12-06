// IoT answer-key checks. MQTT topic matching and the Remaining Length encoding follow the
// rules in the MQTT specification; the telemetry, calibration and timing answers are recomputed.
const js = (key, option, src, extra = {}) => ({ key, lang: 'js', option, src, ...extra })

// MQTT filter matching: '+' matches exactly one level, '#' (last level only) matches the
// parent level and any number of levels below it.
const MATCH = `
const matches = (filter, topic) => {
  const f = filter.split('/'), t = topic.split('/')
  for (let i = 0; i < f.length; i++) {
    if (f[i] === '#') return true
    if (i >= t.length) return false
    if (f[i] !== '+' && f[i] !== t[i]) return false
  }
  return f.length === t.length
}
const list = (xs) => xs.length > 1 ? xs.slice(0, -1).join(', ') + ' and ' + xs.at(-1) : xs.join('')
`

export const checks = [
  js('iot-b-15', '8,640', `console.log((86400 / 10).toLocaleString('en-US'))`),
  js('iot-b-19', '25 °C', `console.log(Math.round(250 / 10) + ' °C')`),

  js('iot-i-04', 'home/kitchen/temperature', MATCH + `
const topics = ['home/kitchen/temperature', 'home/kitchen/oven/temperature', 'home/temperature', 'office/kitchen/temperature']
console.log(list(topics.filter((t) => matches('home/+/temperature', t))))`),
  js('iot-i-05', 'sensors, sensors/room1 and sensors/room1/temp', MATCH + `
const topics = ['sensors', 'sensors/room1', 'sensors/room1/temp', 'devices/sensors']
console.log(list(topics.filter((t) => matches('sensors/#', t))))`),
  js('iot-i-09', '90 seconds', `console.log(1.5 * 60 + ' seconds')`),
  js('iot-i-10', 'About 2.16 MB', `console.log('About ' + (50 * 60 * 24 * 30 / 1e6).toFixed(2) + ' MB')`),
  js('iot-i-14', '50', `const raw0 = 2, raw100 = 102; console.log(String((52 - raw0) * 100 / (raw100 - raw0)))`),
  js('iot-i-15', '22', `const r = [20, 22, 21, 25]; console.log(String(r.reduce((a, b) => a + b) / r.length))`),
  js('iot-i-20', 'About once every 50 seconds', `console.log('About once every ' + Math.round(0.5 / 0.01) + ' seconds')`),

  js('iot-a-04', '0xC1 0x02', `
// Encoding algorithm from the MQTT specification (Remaining Length).
let x = 321
const out = []
do {
  let byte = x % 128
  x = Math.floor(x / 128)
  if (x > 0) byte |= 0x80
  out.push(byte)
} while (x > 0)
console.log(out.map((b) => '0x' + b.toString(16).toUpperCase().padStart(2, '0')).join(' '))`),
  // The option says "about 4.5 hours"; the exact figure from the explanation is 4.55 hours.
  js('iot-a-05', undefined, `const records = Math.floor(65536 / 20); console.log((records * 5 / 3600).toFixed(2))`, { expect: '4.55' }),
  js('iot-a-11', '86,400 before and 1,440 after', `const f = (n) => n.toLocaleString('en-US')
console.log(f(24 * 60 * 60) + ' before and ' + f(24 * 60) + ' after')`),
  js('iot-a-14', 'About 1.7 seconds', `console.log('About ' + (86400 * 20 / 1e6).toFixed(1) + ' seconds')`),
  js('iot-a-17', '10.53', `console.log((0.98 * (10 + 5 * 0.1) + 0.02 * 12).toFixed(2))`),
  js('iot-a-20', 'About 333', `console.log('About ' + Math.round(10000 / 30))`),
]
