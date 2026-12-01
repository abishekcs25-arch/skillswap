
import { Sandbox } from '@vercel/sandbox'
import { NextResponse } from 'next/server'
import { z } from 'zod'

export const runtime = 'nodejs'
export const maxDuration = 30

const requestSchema = z.object({
  code: z.string().min(1).max(10000),
  challengeId: z.literal('python-largest'),
})

const testCases = [
  { input: [12, 45, 7, 89, 23], expected: '89' },
  { input: [3, 8, 2, 15], expected: '15' },
  { input: [-5, -2, -9], expected: '-2' },
  { input: [100], expected: '100' },
  { input: [0, 0, 0], expected: '0' },
]

export async function POST(request: Request) {
  let sandbox: Awaited<ReturnType<typeof Sandbox.create>> | undefined

  try {
    const body = await request.json()
    const parsed = requestSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request or unsupported challenge.' },
        { status: 400 }
      )
    }

    const { code } = parsed.data

    const harness = `
import builtins
import contextlib
import io
import json
import sys

tests = ${JSON.stringify(testCases)}
results = []

for test in tests:
    try:
        test_input = json.dumps(test["input"])
        output = io.StringIO()

        original_input = builtins.input
        original_stdin = sys.stdin

        builtins.input = lambda prompt="": test_input
        sys.stdin = io.StringIO(test_input + "\\n")

        try:
            student_code = open(
                "/vercel/sandbox/student.py",
                encoding="utf-8"
            ).read()

            with contextlib.redirect_stdout(output):
                exec(
                    compile(student_code, "student.py", "exec"),
                    {"__name__": "__main__"}
                )
        finally:
            builtins.input = original_input
            sys.stdin = original_stdin

        lines = [
            line.strip()
            for line in output.getvalue().splitlines()
            if line.strip()
        ]

        actual = lines[-1] if lines else ""
        results.append(actual == test["expected"])

    except Exception as error:
        print("TEST ERROR:", repr(error), file=sys.stderr)
        results.append(False)

print(json.dumps(results))
`

    sandbox = await Sandbox.create({
      image: 'vercel/sandbox/python:al-3.13.1',
      timeout: 20000,
      networkPolicy: 'deny-all',
      persistent: false,
    })

    await sandbox.writeFiles([
      {
        path: '/vercel/sandbox/student.py',
        content: Buffer.from(code, 'utf8'),
      },
      {
        path: '/vercel/sandbox/test_runner.py',
        content: Buffer.from(harness, 'utf8'),
      },
    ])

    const result = await sandbox.runCommand(
      'python3',
      ['/vercel/sandbox/test_runner.py'],
      { timeoutMs: 10000 }
    )

    const output = (await result.stdout()).trim()
    const stderr = await result.stderr()

   
    if (result.exitCode !== 0) {
      console.error('Python runner error:', stderr)

      return NextResponse.json(
        { error: 'Your program could not complete the evaluation.' },
        { status: 500 }
      )
    }

    const results = JSON.parse(output) as boolean[]

    if (
      !Array.isArray(results) ||
      results.length !== testCases.length ||
      results.some(value => typeof value !== 'boolean')
    ) {
      throw new Error('Invalid test runner response.')
    }

    const passedTests = results.filter(Boolean).length
    const score = Math.round(
      (passedTests / testCases.length) * 100
    )

    return NextResponse.json({
      passed: passedTests === testCases.length,
      score,
      passedTests,
      totalTests: testCases.length,
      message: `${passedTests} of ${testCases.length} test cases passed.`,
    })
  } catch (error) {
    console.error('Python evaluation failed:', error)

    return NextResponse.json(
      { error: 'Evaluation failed. Please try again.' },
      { status: 500 }
    )
  } finally {
    if (sandbox) {
      await sandbox.stop().catch(() => {})
    }
  }
}
