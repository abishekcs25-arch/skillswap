import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/supabase/require-user'
import { getVerificationRecord } from '@/lib/assessments/server/service'
import { toErrorResponse } from '@/lib/assessments/server/http'

/** The signed-in member's real badges and assessment history. */
export async function GET() {
  const guard = await requireUser()
  if (!guard.ok) return guard.response
  try {
    return NextResponse.json(await getVerificationRecord(guard.user.id))
  } catch (error) {
    return toErrorResponse(error, 'Unable to load your verification record.')
  }
}
