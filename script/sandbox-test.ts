
import { Sandbox } from '@vercel/sandbox'

async function main() {
  let sandbox: Awaited<ReturnType<typeof Sandbox.create>> | undefined

  try {
    console.log('Creating isolated Python sandbox...')

    sandbox = await Sandbox.create({
      image: 'vercel/sandbox/python:al-3.13.1',
      timeout: 60_000,
      networkPolicy: 'deny-all',
      persistent: false,
    })

    console.log('Sandbox created successfully.')

    const result = await sandbox.runCommand(
  'python3',
  ['-c', 'print(10 + 20)']
)

    console.log('Exit code:', result.exitCode)
    console.log('Output:', await result.stdout())

    if (result.exitCode !== 0) {
      throw new Error('Python test failed.')
    }

    console.log('SUCCESS: Python execution works!')
  } finally {
    if (sandbox) {
      await sandbox.stop()
      console.log('Sandbox stopped.')
    }
  }
}

main().catch((error) => {
  console.error('Sandbox test failed:', error)
  process.exitCode = 1
})
