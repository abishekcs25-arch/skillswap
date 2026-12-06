import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/supabase/require-user'
import { submitPractical } from '@/lib/assessments/server/service'
import { readJson, toErrorResponse } from '@/lib/assessments/server/http'

export const runtime = 'nodejs'
// Sandbox start-up plus up to 35 seconds of test execution.
export const maxDuration = 60

/** Runs a practical submission against hidden tests in an isolated sandbox. */
export async function POST(request: Request) {
  const guard = await requireUser()
  if (!guard.ok) return guard.response
  const body = await readJson(request)
  if (!body) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  try {
    return NextResponse.json(await submitPractical(guard.user.id, body.skillId, body.level, body.code))
  } catch (error) {
    return toErrorResponse(error, 'Evaluation failed. Please try again later.')
  }
}
