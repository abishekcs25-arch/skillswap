// Runs a Python file under Pyodide (CPython compiled to WebAssembly) with numpy and
// pandas loaded. verify-code.mjs uses it for pandas checks on machines where the
// native pandas build cannot load. Pyodide is not a project dependency: install it
// anywhere (npm install pyodide) and point PYODIDE_DIR at that folder.
//
//   PYODIDE_DIR=/path/to/folder node scripts/question-bank/run-pyodide.mjs script.py
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const entry = path.join(process.env.PYODIDE_DIR ?? '', 'node_modules', 'pyodide', 'pyodide.mjs')
const { loadPyodide } = await import(pathToFileURL(entry).href)
const py = await loadPyodide({
  stdout: (s) => process.stdout.write(s + '\n'),
  stderr: (s) => process.stderr.write(s + '\n'),
})
await py.loadPackage(['numpy', 'pandas'], { messageCallback: () => {} })
try {
  await py.runPythonAsync(fs.readFileSync(process.argv[2], 'utf8'))
} catch (error) {
  process.stderr.write(String(error.message ?? error) + '\n')
  process.exitCode = 1
}
