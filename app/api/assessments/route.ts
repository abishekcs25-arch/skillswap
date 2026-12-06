import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/supabase/require-user'
import { getCatalog } from '@/lib/assessments/server/service'
import { toErrorResponse } from '@/lib/assessments/server/http'

/** Lists published assessments and whether the signed-in member can take each one now. */
export async function GET() {
  const guard = await requireUser()
  if (!guard.ok) return guard.response
  try {
    return NextResponse.json(await getCatalog(guard.user.id))
  } catch (error) {
    return toErrorResponse(error, 'Unable to load assessments.')
  }
}
