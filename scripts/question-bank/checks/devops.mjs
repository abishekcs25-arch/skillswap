// DevOps answer-key checks. Git questions are run against real throwaway repositories
// created in the OS temp folder; the SRE and delivery numbers are recomputed.
const GIT = `
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bank-git-'))
const CONFIG = ['-c', 'user.name=Check', '-c', 'user.email=check@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', '-c', 'core.hooksPath=' + path.join(dir, 'no-hooks')]
const git = (...args) => execFileSync('git', [...CONFIG, ...args], { cwd: dir, encoding: 'utf8' }).trim()
const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text) }
const read = (file) => fs.readFileSync(path.join(dir, file), 'utf8')
const commit = (file, text, message) => { write(file, text); git('add', file); git('commit', '-q', '-m', message) }
const count = () => Number(git('rev-list', '--count', 'HEAD'))
git('init', '-q', '-b', 'main')
`
const gitCheck = (key, expect, body) => ({ key, lang: 'node', expect, src: GIT + body + "\nfs.rmSync(dir, { recursive: true, force: true })\n" })
const js = (key, option, src) => ({ key, lang: 'js', option, src })

export const checks = [
  gitCheck('devops-b-20', '.env dist/app.js', `write('.gitignore', '.env\\ndist/\\n')
write('.env', 'SECRET=1'); write('dist/app.js', 'x'); write('src.js', 'y')
console.log(git('check-ignore', '.env', 'dist/app.js', '--', ).split('\\n').join(' '))`),

  gitCheck('devops-i-03', '3 commits, file back to A', `commit('f.txt', 'A', 'first'); commit('f.txt', 'B', 'second')
git('revert', '--no-edit', 'HEAD')
console.log(count() + ' commits, file back to ' + read('f.txt'))`),
  gitCheck('devops-i-04', '1 commit, staged: f.txt', `commit('f.txt', 'A', 'first'); commit('f.txt', 'B', 'second')
git('reset', '--soft', 'HEAD~1')
console.log(count() + ' commit, staged: ' + git('diff', '--cached', '--name-only') + (read('f.txt') === 'B' ? '' : ' (changes lost)'))`),
  gitCheck('devops-i-06', 'fast-forward: 1 parent; --no-ff: 2 parents', `commit('a.txt', 'A', 'base')
git('checkout', '-q', '-b', 'feat'); commit('b.txt', 'B', 'feature work'); git('checkout', '-q', 'main')
const parents = () => git('rev-list', '--parents', '-n', '1', 'HEAD').split(' ').length - 1
git('merge', '-q', 'feat'); const ff = parents()
git('reset', '-q', '--hard', 'HEAD~1'); git('merge', '-q', '--no-ff', '--no-edit', 'feat')
console.log('fast-forward: ' + ff + ' parent; --no-ff: ' + parents() + ' parents')`),
  js('devops-i-15', '43.2 minutes', `console.log(+(30 * 24 * 60 * 0.001).toFixed(4) + ' minutes')`),

  js('devops-a-05', '15%', `console.log(6 / 40 * 100 + '%')`),
  js('devops-a-09', 'About 10', `console.log('About ' + Math.ceil(Math.log2(1000)))`),
  // A realistic backport: main has moved on, so the picked commit gets a new parent. (If
  // nothing differed - same parent, tree, author and second - Git would rebuild the
  // identical commit and ID, which is content addressing at work.)
  gitCheck('devops-a-10', 'b.txt applied as a new commit', `commit('a.txt', 'A', 'base')
git('checkout', '-q', '-b', 'feat'); commit('b.txt', 'B', 'fix'); const fix = git('rev-parse', 'HEAD'); commit('c.txt', 'C', 'more')
git('checkout', '-q', 'main'); commit('r.txt', 'R', 'release work'); git('cherry-pick', fix)
const applied = fs.existsSync(path.join(dir, 'b.txt')) && !fs.existsSync(path.join(dir, 'c.txt'))
console.log((applied ? 'b.txt applied' : 'wrong files') + (git('rev-parse', 'HEAD') !== fix ? ' as a new commit' : ' with the same ID'))`),
  js('devops-a-12', '13', `const replicas = 10; console.log(String(replicas + Math.ceil(replicas * 0.25)))`),
  js('devops-a-14', 'After 15 days', `console.log('After ' + 30 / 2 + ' days')`),
]
