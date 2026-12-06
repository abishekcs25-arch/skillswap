// Cybersecurity answer-key checks, run with Node's built-in crypto and SQLite: the
// cryptographic properties the questions describe are demonstrated, not assumed.
const js = (key, extra, src) => ({ key, lang: 'js', ...extra, src: "import crypto from 'node:crypto'\n" + src })

export const checks = [
  js('cybersecurity-b-09', { expect: 'secret' }, `console.log(Buffer.from('c2VjcmV0', 'base64').toString())`),
  js('cybersecurity-b-18', { option: '64' }, `console.log(String(crypto.createHash('sha256').update('anything').digest('hex').length))`),

  js('cybersecurity-i-01', { expect: 'decrypted with private key: hi Asha; with public key: fails' }, `const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const sealed = crypto.publicEncrypt(publicKey, Buffer.from('hi Asha'))
let other = 'works'
try { crypto.publicDecrypt(publicKey, sealed) } catch { other = 'fails' }
console.log('decrypted with private key: ' + crypto.privateDecrypt(privateKey, sealed) + '; with public key: ' + other)`),
  js('cybersecurity-i-02', { expect: 'original true, altered false' }, `const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519')
const sig = crypto.sign(null, Buffer.from('pay 100'), privateKey)
console.log('original ' + crypto.verify(null, Buffer.from('pay 100'), publicKey, sig) + ', altered ' + crypto.verify(null, Buffer.from('pay 900'), publicKey, sig))`),
  js('cybersecurity-i-03', { expect: 'same password, different hashes: true' }, `const h = () => crypto.scryptSync('hunter2', crypto.randomBytes(16), 32).toString('hex')
console.log('same password, different hashes: ' + (h() !== h()))`),
  js('cybersecurity-i-05', { expect: 'genuine true, tampered false' }, `const key = crypto.randomBytes(32)
const mac = (m) => crypto.createHmac('sha256', key).update(m).digest()
const tag = mac('amount=100')
console.log('genuine ' + crypto.timingSafeEqual(tag, mac('amount=100')) + ', tampered ' + crypto.timingSafeEqual(tag, mac('amount=900')))`),
  js('cybersecurity-i-07', { expect: 'concatenated: 3 rows; parameterised: 0 rows' }, `import { DatabaseSync } from 'node:sqlite'
const db = new DatabaseSync(':memory:')
db.exec("CREATE TABLE users (name TEXT, password TEXT); INSERT INTO users VALUES ('a', 'x'), ('b', 'y'), ('c', 'z')")
const input = "' OR '1'='1"
const concat = db.prepare("SELECT * FROM users WHERE password = '" + input + "'").all().length
const param = db.prepare('SELECT * FROM users WHERE password = ?').all(input).length
console.log('concatenated: ' + concat + ' rows; parameterised: ' + param + ' rows')`),
  js('cybersecurity-i-10', { option: 'About 52 bits' }, `console.log('About ' + Math.round(4 * Math.log2(7776)) + ' bits')`),
  js('cybersecurity-i-18', { expect: '{"sub":"42","role":"admin"}' }, `const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const token = b64url({ alg: 'HS256', typ: 'JWT' }) + '.' + b64url({ sub: '42', role: 'admin' }) + '.' + crypto.randomBytes(32).toString('base64url')
console.log(Buffer.from(token.split('.')[1], 'base64url').toString())`),

  js('cybersecurity-a-01', { expect: 'untouched: ok; one bit flipped: decryption failed' }, `const key = crypto.randomBytes(32), iv = crypto.randomBytes(12)
const c = crypto.createCipheriv('aes-256-gcm', key, iv)
const ct = Buffer.concat([c.update('transfer 100 to Asha'), c.final()]), tag = c.getAuthTag()
const open = (data) => { const d = crypto.createDecipheriv('aes-256-gcm', key, iv); d.setAuthTag(tag); try { d.update(data); d.final(); return 'ok' } catch { return 'decryption failed' } }
const bad = Buffer.from(ct); bad[0] ^= 1
console.log('untouched: ' + open(ct) + '; one bit flipped: ' + open(bad))`),
  js('cybersecurity-a-20', { option: '2' }, `const pow = (b, e, m) => { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n } return r }
const p = 23n, g = 5n, A = pow(g, 6n, p), B = pow(g, 15n, p)
const s1 = pow(B, 6n, p), s2 = pow(A, 15n, p)
if (A !== 8n || B !== 19n || s1 !== s2) throw new Error('unexpected ' + [A, B, s1, s2])
console.log(String(s1))`),
]
