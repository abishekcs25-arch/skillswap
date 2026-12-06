import 'server-only'
import { Readable, Writable } from 'node:stream'
import { Sandbox } from '@vercel/sandbox'
import type { HiddenTest } from './practical-tests'

/**
 * Runs untrusted student Python code against hidden tests inside a Vercel
 * Sandbox (a Firecracker microVM with no network access).
 *
 * Security model:
 *  - Each test is a separate `python3` process. Student code never shares an
 *    interpreter with the grader, so it cannot rewrite results or exit early
 *    with a forged report.
 *  - Test inputs are streamed on stdin one at a time; expected outputs never
 *    leave this Node process. Nothing about the tests is written to the
 *    sandbox filesystem.
 *  - Every test has its own time limit (SIGKILL on expiry), the whole run has
 *    a budget, output is capped, and the VM gets 1 vCPU with no network.
 *  - Only pass/fail counts are returned, never the program's output on hidden
 *    inputs, so hidden inputs cannot be read back through the response.
 */

const PYTHON_IMAGE = 'vercel/sandbox/python:al-3.13.1'
const SANDBOX_LIFETIME_MS = 60_000
const PER_TEST_TIMEOUT_MS = 3_000
const TOTAL_BUDGET_MS = 35_000
const MAX_OUTPUT_BYTES = 64 * 1024
const STUDENT_FILE = '/vercel/sandbox/student.py'

export class SandboxUnavailableError extends Error {}

export interface PythonRunResult {
  passedTests: number
  totalTests: number
  /** Per-test outcome, in order. Never includes the program output. */
  outcomes: ('passed' | 'wrong_answer' | 'runtime_error' | 'time_limit' | 'output_limit')[]
}

/** True when this deployment has credentials for Vercel Sandbox. */
export function isSandboxConfigured(): boolean {
  return Boolean(
    process.env.VERCEL === '1' ||
      process.env.VERCEL_OIDC_TOKEN ||
      (process.env.VERCEL_TOKEN && process.env.VERCEL_TEAM_ID && process.env.VERCEL_PROJECT_ID)
  )
}

/** Normalise program output: ignore trailing spaces and trailing blank lines. */
export function normaliseOutput(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/\n+$/, '')
}

/** A writable stream that keeps at most `limit` bytes and records overflow. */
class CappedSink extends Writable {
  private chunks: Buffer[] = []
  private size = 0
  overflowed = false

  constructor(private readonly limit: number) {
    super()
  }

  _write(chunk: Buffer | string, _enc: BufferEncoding, done: (error?: Error | null) => void) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    const room = this.limit - this.size
    if (buf.length > room) {
      this.overflowed = true
      if (room > 0) this.chunks.push(buf.subarray(0, room))
      this.size = this.limit
    } else {
      this.chunks.push(buf)
      this.size += buf.length
    }
    done()
  }

  text() {
    return Buffer.concat(this.chunks).toString('utf8')
  }
}

function credentials() {
  const { VERCEL_TOKEN, VERCEL_TEAM_ID, VERCEL_PROJECT_ID } = process.env
  return VERCEL_TOKEN && VERCEL_TEAM_ID && VERCEL_PROJECT_ID
    ? { token: VERCEL_TOKEN, teamId: VERCEL_TEAM_ID, projectId: VERCEL_PROJECT_ID }
    : {}
}

export async function runPythonAgainstTests(
  code: string,
  tests: HiddenTest[]
): Promise<PythonRunResult> {
  if (!isSandboxConfigured()) {
    throw new SandboxUnavailableError('Code execution is not configured on this server.')
  }
  if (tests.length === 0) {
    throw new Error('This challenge has no hidden tests configured.')
  }

  let sandbox: Awaited<ReturnType<typeof Sandbox.create>> | undefined
  try {
    try {
      sandbox = await Sandbox.create({
        ...credentials(),
        image: PYTHON_IMAGE,
        resources: { vcpus: 1 },
        timeout: SANDBOX_LIFETIME_MS,
        networkPolicy: 'deny-all',
        persistent: false,
      })
      await sandbox.writeFiles([{ path: STUDENT_FILE, content: Buffer.from(code, 'utf8') }])
    } catch (error) {
      console.error('Sandbox start failed:', error)
      throw new SandboxUnavailableError('The code runner is temporarily unavailable.')
    }

    const deadline = Date.now() + TOTAL_BUDGET_MS
    const outcomes: PythonRunResult['outcomes'] = []

    for (const test of tests) {
      if (Date.now() >= deadline) {
        outcomes.push('time_limit')
        continue
      }

      const stdout = new CappedSink(MAX_OUTPUT_BYTES)
      const stderr = new CappedSink(4 * 1024)
      const started = Date.now()
      const timeoutMs = Math.min(PER_TEST_TIMEOUT_MS, deadline - started)

      try {
        const result = await sandbox.runCommand({
          cmd: 'python3',
          // -I: isolated mode (ignores PYTHON* env vars and the user site directory).
          args: ['-I', STUDENT_FILE],
          stdin: Readable.from([`${test.input}\n`]),
          stdout,
          stderr,
          timeoutMs,
        })

        if (stdout.overflowed) {
          outcomes.push('output_limit')
        } else if (result.exitCode !== 0) {
          outcomes.push(Date.now() - started >= timeoutMs ? 'time_limit' : 'runtime_error')
        } else {
          outcomes.push(
            normaliseOutput(stdout.text()) === normaliseOutput(test.expected)
              ? 'passed'
              : 'wrong_answer'
          )
        }
      } catch {
        // The sandbox kills the process when its time limit is reached.
        outcomes.push(Date.now() - started >= timeoutMs ? 'time_limit' : 'runtime_error')
      }
    }

    return {
      passedTests: outcomes.filter((o) => o === 'passed').length,
      totalTests: tests.length,
      outcomes,
    }
  } finally {
    if (sandbox) await sandbox.stop().catch(() => {})
  }
}
