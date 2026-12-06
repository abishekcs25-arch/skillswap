import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/supabase/require-user'
import { submitMcqAttempt } from '@/lib/assessments/server/service'
import { readJson, toErrorResponse } from '@/lib/assessments/server/http'

/** Grades a knowledge-check attempt on the server and issues a badge on a pass. */
export async function POST(request: Request) {
  const guard = await requireUser()
  if (!guard.ok) return guard.response
  const body = await readJson(request)
  if (!body) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  try {
    return NextResponse.json(await submitMcqAttempt(guard.user.id, body.attemptId, body.answers))
  } catch (error) {
    return toErrorResponse(error, 'Unable to submit the assessment.')
  }
}
