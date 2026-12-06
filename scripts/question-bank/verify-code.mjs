// Proves answer keys by running code. Each file in scripts/question-bank/checks
// exports `checks`: snippets tied to a question key. The runner executes each
// snippet with the real toolchain and confirms that the option marked correct
// in supabase/seed/question-bank/<skill>.json matches what actually happens.
//
//   npm run bank:verify            every subject that has a checks file
//   npm run bank:verify -- python  one subject
//
// A check is { key, lang, src?, prefix?, suffix?, ... }. Without src, the runner
// uses the code block shown in the question itself (wrapped in prefix/suffix),
// so what students see is exactly what was run. One expectation:
//   option: 'text'      stdout must equal this, and it must be the marked answer
//   expect: 'text'      stdout must equal this (supporting fact, not the key itself)
//   throws: 'Name'      the program must fail and stderr must mention Name
//   compileFail: true   the compiler must reject the program
// Add `option` alongside throws/compileFail to also tie it to the marked answer.
// lang: python | cpp | go | rust | js | sql (sql runs in node:sqlite; src is the script,
// stdout is the last statement's rows as "a|b" joined by "; ").
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const HERE = import.meta.dirname
const BANK = path.join(HERE, '..', '..', 'supabase', 'seed', 'question-bank')
const CHECKS = path.join(HERE, 'checks')
const exe = process.platform === 'win32' ? '.exe' : ''

function works(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8' })
  return r.status === 0 ? (r.stdout + r.stderr).trim() : null
}
const pythonCmd = ['python3', 'python', 'py'].find((c) => /^Python 3/.test(works(c, ['--version']) ?? ''))
const have = {
  python: Boolean(pythonCmd),
  cpp: Boolean(works('g++', ['--version'])),
  go: Boolean(works('go', ['version'])),
  rust: Boolean(works('rustc', ['--version'])),
  js: true,
  sql: true,
}

function runSql(src) {
  const db = new DatabaseSync(':memory:')
  const statements = src.split(/;\s*(?:\n|$)/).map((s) => s.trim()).filter(Boolean)
  const last = statements.pop()
  try {
    for (const s of statements) db.exec(s)
    const rows = db.prepare(last).all()
    return { status: 0, stdout: rows.map((r) => Object.values(r).join('|')).join('; '), stderr: '' }
  } catch (error) {
    return { status: 1, stdout: '', stderr: String(error.message) }
  }
}

/** The first fenced code block in a prompt. */
function promptCode(q) {
  const m = /```[\w+#-]*\n([\s\S]*?)\n```/.exec(q?.prompt ?? '')
  return m ? m[1] : null
}

/** Returns { compiled, status, stdout, stderr }. */
function execute(check, dir) {
  const opts = { encoding: 'utf8', timeout: 30000, cwd: dir }
  const write = (name) => {
    const file = path.join(dir, name)
    fs.writeFileSync(file, check.src)
    return file
  }
  const compileThenRun = (compile, binary) => {
    const c = spawnSync(compile[0], compile.slice(1), opts)
    if (c.status !== 0) return { compiled: false, status: c.status, stdout: '', stderr: c.stderr + c.stdout }
    const r = spawnSync(binary, [], opts)
    return { compiled: true, status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' }
  }
  switch (check.lang) {
    case 'python': {
      const r = spawnSync(pythonCmd, ['-I', write('main.py')], opts)
      const syntax = /SyntaxError|IndentationError/.test(r.stderr) && !r.stdout
      return { compiled: !syntax, status: r.status, stdout: r.stdout, stderr: r.stderr }
    }
    case 'js': {
      const r = spawnSync(process.execPath, [write('main.mjs')], opts)
      return { compiled: !/SyntaxError/.test(r.stderr), status: r.status, stdout: r.stdout, stderr: r.stderr }
    }
    case 'cpp':
      return compileThenRun(['g++', '-std=c++20', '-O0', '-w', write('main.cpp'), '-o', path.join(dir, 'main' + exe)], path.join(dir, 'main' + exe))
    case 'go': {
      write('main.go')
      return compileThenRun(['go', 'build', '-o', path.join(dir, 'main' + exe), 'main.go'], path.join(dir, 'main' + exe))
    }
    case 'rust':
      return compileThenRun(['rustc', '--edition', '2021', '-A', 'warnings', write('main.rs'), '-o', path.join(dir, 'main' + exe)], path.join(dir, 'main' + exe))
    case 'sql':
      return { compiled: true, ...runSql(check.src) }
    default:
      throw new Error(`unknown lang ${check.lang}`)
  }
}

const only = process.argv[2]
const files = fs.readdirSync(CHECKS).filter((f) => f.endsWith('.mjs') && (!only || f === `${only}.mjs`)).sort()
let failures = 0
let skipped = 0
let passed = 0
for (const file of files) {
  const skill = file.replace(/\.mjs$/, '')
  const bank = JSON.parse(fs.readFileSync(path.join(BANK, `${skill}.json`), 'utf8'))
  const byKey = Object.fromEntries(Object.values(bank.levels).flat().map((q) => [q.key, q]))
  const { checks } = await import(pathToFileURL(path.join(CHECKS, file)).href)
  const keys = new Set()
  const work = fs.mkdtempSync(path.join(os.tmpdir(), `bank-${skill}-`))
  console.log(`\n== ${skill}`)
  checks.forEach((check, i) => {
    keys.add(check.key)
    if (!have[check.lang]) {
      skipped++
      console.log(`SKIP ${check.key.padEnd(12)} no ${check.lang} toolchain`)
      return
    }
    const q = byKey[check.key]
    const shown = check.src === undefined ? promptCode(q) : null
    if (check.src === undefined && shown === null) {
      failures++
      console.log(`FAIL ${check.key.padEnd(12)} no src given and the question shows no code`)
      return
    }
    const src = check.src ?? (check.prefix ?? '') + shown + (check.suffix ?? '')
    const dir = path.join(work, `c${i}`)
    fs.mkdirSync(dir)
    const r = execute({ ...check, src }, dir)
    const out = (r.stdout ?? '').replace(/\r\n/g, '\n').trim()
    let ok
    let detail
    if (check.compileFail) {
      ok = !r.compiled
      detail = ok ? 'rejected by the compiler, as expected' : 'COMPILED but should not'
    } else if (!r.compiled) {
      ok = false
      detail = 'does not compile: ' + r.stderr.trim().split('\n').slice(-3).join(' / ')
    } else if (check.throws) {
      ok = r.status !== 0 && r.stderr.includes(check.throws)
      detail = ok ? `fails with ${check.throws}` : `exit ${r.status}; stderr: ${r.stderr.trim().split('\n').pop()}`
    } else {
      const want = check.expect ?? check.option
      ok = r.status === 0 && out === want
      detail = ok ? `output "${out}"` : `exit ${r.status}, output "${out}" != "${want}" ${r.stderr.trim().split('\n').pop() ?? ''}`
    }
    if (!q) {
      ok = false
      detail += ' | NO SUCH QUESTION'
    } else if (check.option !== undefined && q.options[q.correctOption] !== check.option) {
      ok = false
      detail += ` | KEY MISMATCH: marked "${q.options[q.correctOption]}"`
    }
    ok ? passed++ : failures++
    console.log(`${ok ? 'PASS' : 'FAIL'} ${check.key.padEnd(12)} ${detail}`)
  })
  console.log(`   ${checks.length} checks covering ${keys.size} questions`)
  fs.rmSync(work, { recursive: true, force: true })
}
console.log(`\n${passed} passed, ${failures} failed, ${skipped} skipped (missing toolchain).`)
process.exit(failures ? 1 : 0)
