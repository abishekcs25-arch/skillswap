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
//   compileFail: true   the compiler must reject the program (or a string its message must contain)
// Add `option` alongside throws/compileFail to also tie it to the marked answer.
// lang: python | pandas | c | cpp | go | rust | js | node | jsx | sql
//   c/cpp/go/rust  compiled to WebAssembly (WASI) and run in Node; wasm32 is a 32-bit,
//                  little-endian target, like most microcontrollers
//   sql     runs in node:sqlite; stdout is the last statement's rows as "a|b" joined by "; "
//   pandas  a local Python that can import pandas, else Pyodide from PYODIDE_DIR
//   node    CommonJS; packages resolve from the project's node_modules and CHECK_NODE_PATH
//   jsx     like node, after compiling JSX with the project's TypeScript
// needs: ['express']  skip (not fail) when a package cannot be resolved.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { DatabaseSync } from 'node:sqlite'

const HERE = import.meta.dirname
const BANK = path.join(HERE, '..', '..', 'supabase', 'seed', 'question-bank')
const CHECKS = path.join(HERE, 'checks')
const WASI_RUNNER = path.join(HERE, 'run-wasi.mjs')

function works(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8' })
  return r.status === 0 ? (r.stdout + r.stderr).trim() : null
}
/** First command that runs, trying the name on PATH and then standard install locations. */
function findTool(name, args, extraPaths = []) {
  const home = os.homedir()
  const local = process.env.LOCALAPPDATA ?? ''
  const candidates = [name, ...extraPaths.map((p) => p.replace('~', home).replace('%LOCALAPPDATA%', local))]
  return candidates.find((c) => works(c, args) !== null) ?? null
}

// Compiled languages are built to WebAssembly (WASI) and run inside Node's
// sandbox, so no native executable is ever produced or launched.
const pythonCmd = ['python3', 'python', 'py'].find((c) => /^Python 3/.test(works(c, ['--version']) ?? ''))
const goCmd = findTool('go', ['version'], ['C:/Program Files/Go/bin/go.exe', '/usr/local/go/bin/go'])
const rustcCmd = findTool('rustc', ['--version'], ['~/.cargo/bin/rustc', '~/.cargo/bin/rustc.exe'])
const rustWasm = rustcCmd && works(rustcCmd, ['--print', 'sysroot']) !== null &&
  fs.existsSync(path.join(works(rustcCmd, ['--print', 'sysroot']), 'lib', 'rustlib', 'wasm32-wasip1'))
/** winget installs Zig as a portable package without always adding a PATH link. */
function wingetZig() {
  const root = path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WinGet', 'Packages')
  if (!fs.existsSync(root)) return []
  return fs.readdirSync(root).filter((d) => d.startsWith('zig.zig_')).flatMap((d) =>
    fs.readdirSync(path.join(root, d)).map((sub) => path.join(root, d, sub, 'zig.exe')))
}
const zigCmd = findTool('zig', ['version'], ['%LOCALAPPDATA%/Microsoft/WinGet/Links/zig.exe', ...wingetZig()])
// pandas: a local Python that can import it, else Pyodide (WebAssembly) from PYODIDE_DIR.
const PYODIDE_RUNNER = path.join(HERE, 'run-pyodide.mjs')
const nativePandas = Boolean(pythonCmd) && works(pythonCmd, ['-E', '-c', 'import pandas']) !== null
const pyodide = !nativePandas && Boolean(process.env.PYODIDE_DIR) &&
  fs.existsSync(path.join(process.env.PYODIDE_DIR, 'node_modules', 'pyodide', 'pyodide.mjs'))
// node/jsx checks are CommonJS, so packages resolve through NODE_PATH: the project's
// node_modules (React, TypeScript) plus CHECK_NODE_PATH for extras such as express or jsdom.
const PROJECT_MODULES = path.join(HERE, '..', '..', 'node_modules')
const MODULE_DIRS = [PROJECT_MODULES, ...(process.env.CHECK_NODE_PATH ?? '').split(path.delimiter).filter(Boolean)]
const requireFrom = MODULE_DIRS.map((dir) => createRequire(path.join(dir, 'noop.js')))
/** The require function that can find a package, or undefined. */
const finderOf = (name) => requireFrom.find((req) => { try { req.resolve(name); return true } catch { return false } })
const resolvable = (name) => Boolean(finderOf(name))
const typescript = finderOf('typescript')?.('typescript') ?? null
const have = {
  python: Boolean(pythonCmd),
  pandas: nativePandas || pyodide,
  cpp: Boolean(zigCmd),
  c: Boolean(zigCmd),
  go: Boolean(goCmd),
  rust: Boolean(rustWasm),
  js: true,
  node: true,
  jsx: Boolean(typescript),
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
  const wasm = path.join(dir, 'main.wasm')
  const compileThenRun = (compile, env) => {
    const c = spawnSync(compile[0], compile.slice(1), { ...opts, timeout: 180000, env: { ...process.env, ...env } })
    if (c.status !== 0) return { compiled: false, status: c.status, stdout: '', stderr: (c.stderr ?? '') + (c.stdout ?? '') }
    const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', WASI_RUNNER, wasm], opts)
    return { compiled: true, status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' }
  }
  switch (check.lang) {
    case 'python': {
      const r = spawnSync(pythonCmd, ['-I', write('main.py')], opts)
      const syntax = /SyntaxError|IndentationError/.test(r.stderr) && !r.stdout
      return { compiled: !syntax, status: r.status, stdout: r.stdout, stderr: r.stderr }
    }
    case 'pandas': {
      // -E ignores PYTHON* variables but keeps the user site-packages, where pandas often lives.
      const r = nativePandas
        ? spawnSync(pythonCmd, ['-E', write('main.py')], { ...opts, timeout: 120000 })
        : spawnSync(process.execPath, [PYODIDE_RUNNER, write('main.py')], { ...opts, timeout: 180000 })
      return { compiled: !/SyntaxError/.test(r.stderr ?? ''), status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' }
    }
    case 'node':
    case 'jsx': {
      let code = check.src
      if (check.lang === 'jsx') {
        const t = typescript.transpileModule(code, {
          fileName: 'main.tsx',
          reportDiagnostics: true,
          compilerOptions: { jsx: typescript.JsxEmit.ReactJSX, module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022, esModuleInterop: true },
        })
        if (t.diagnostics?.length) return { compiled: false, status: 1, stdout: '', stderr: t.diagnostics.map((d) => typescript.flattenDiagnosticMessageText(d.messageText, ' ')).join(' / ') }
        code = t.outputText
      }
      const file = path.join(dir, 'main.cjs')
      fs.writeFileSync(file, code)
      const env = { ...process.env, NODE_PATH: MODULE_DIRS.join(path.delimiter) }
      const r = spawnSync(process.execPath, [file], { ...opts, env })
      return { compiled: !/SyntaxError/.test(r.stderr), status: r.status, stdout: r.stdout, stderr: r.stderr }
    }
    case 'js': {
      const r = spawnSync(process.execPath, [write('main.mjs')], opts)
      return { compiled: !/SyntaxError/.test(r.stderr), status: r.status, stdout: r.stdout, stderr: r.stderr }
    }
    case 'cpp':
      // WASI's C++ runtime has no exception unwinding, so programs that throw cannot run here.
      return compileThenRun([zigCmd, 'c++', '-target', 'wasm32-wasi', '-std=c++20', '-O0', '-w', '-fno-exceptions', write('main.cpp'), '-o', wasm])
    case 'c':
      return compileThenRun([zigCmd, 'cc', '-target', 'wasm32-wasi', '-std=c11', '-O0', '-w', write('main.c'), '-o', wasm])
    case 'go': {
      write('main.go')
      // Pin the language version so semantics such as per-iteration loop variables are fixed.
      fs.writeFileSync(path.join(dir, 'go.mod'), 'module main\n\ngo 1.23\n')
      return compileThenRun([goCmd, 'build', '-o', wasm, 'main.go'], { GOOS: 'wasip1', GOARCH: 'wasm', GOFLAGS: '' })
    }
    case 'rust':
      return compileThenRun([rustcCmd, '--edition', '2021', '--target', 'wasm32-wasip1', '-A', 'warnings', write('main.rs'), '-o', wasm])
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
    const missing = (check.needs ?? []).filter((name) => !resolvable(name))
    if (missing.length) {
      skipped++
      console.log(`SKIP ${check.key.padEnd(12)} needs ${missing.join(', ')} (set CHECK_NODE_PATH to a node_modules folder that has it)`)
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
      // compileFail may be a string the compiler's message must contain, proving the reason.
      const reason = typeof check.compileFail === 'string' ? check.compileFail : null
      ok = !r.compiled && (!reason || r.stderr.includes(reason))
      detail = r.compiled ? 'COMPILED but should not'
        : ok ? `rejected by the compiler${reason ? `: ${reason}` : ''}`
        : `rejected for another reason: ${r.stderr.trim().split('\n').slice(0, 2).join(' / ')}`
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
