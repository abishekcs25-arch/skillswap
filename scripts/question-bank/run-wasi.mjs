// Runs a WASI (preview1) module inside Node's sandbox: no preopened directories,
// no environment variables and no network. Used by verify-code.mjs so compiled
// Go, Rust and C++ checks run as WebAssembly instead of native executables.
//
//   node scripts/question-bank/run-wasi.mjs program.wasm
import fs from 'node:fs'
import { WASI } from 'node:wasi'

const wasi = new WASI({ version: 'preview1', args: ['main'], env: {}, preopens: {}, returnOnExit: true })
const { instance } = await WebAssembly.instantiate(fs.readFileSync(process.argv[2]), wasi.getImportObject())
process.exitCode = wasi.start(instance)
