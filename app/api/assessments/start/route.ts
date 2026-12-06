import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/supabase/require-user'
import { startMcqAttempt } from '@/lib/assessments/server/service'
import { readJson, toErrorResponse } from '@/lib/assessments/server/http'

/** Starts (or resumes) a server-timed knowledge-check attempt. */
export async function POST(request: Request) {
  const guard = await requireUser()
  if (!guard.ok) return guard.response
  const body = await readJson(request)
  if (!body) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  try {
    return NextResponse.json(await startMcqAttempt(guard.user.id, body.skillId, body.level))
  } catch (error) {
    return toErrorResponse(error, 'Unable to start the assessment.')
  }
}
