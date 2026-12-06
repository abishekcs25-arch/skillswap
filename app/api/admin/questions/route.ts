import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/supabase/require-user'
import { getBankCounts, saveApprovedQuestion } from '@/lib/assessments/server/question-bank'
import { readJson, toErrorResponse } from '@/lib/assessments/server/http'

/** Approved-question counts per skill and level. Admins only. */
export async function GET() {
  const guard = await requireAdmin()
  if (!guard.ok) return guard.response
  try {
    return NextResponse.json({
      counts: await getBankCounts(),
      generatorEnabled: Boolean(process.env.ANTHROPIC_API_KEY),
    })
  } catch (error) {
    return toErrorResponse(error, 'Unable to load the question bank.')
  }
}

/** Saves one reviewed question, with its answer key, to the live bank. Admins only. */
export async function POST(request: Request) {
  const guard = await requireAdmin()
  if (!guard.ok) return guard.response
  const body = await readJson(request)
  if (!body) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  try {
    return NextResponse.json(await saveApprovedQuestion(body.skillId, body.level, body.question), { status: 201 })
  } catch (error) {
    return toErrorResponse(error, 'Unable to save the question.')
  }
}
