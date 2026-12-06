import 'server-only'
import { NextResponse } from 'next/server'
import { AssessmentError } from './service'

// Postgres / PostgREST codes meaning the database is missing a table or column the code
// expects: the latest migration has not been applied to this Supabase project.
const SCHEMA_MISSING_CODES = new Set(['PGRST205', 'PGRST204', '42P01', '42703'])

function isSchemaMissing(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code
  return typeof code === 'string' && SCHEMA_MISSING_CODES.has(code)
}

/** Turns service errors into JSON responses without leaking internals. */
export function toErrorResponse(error: unknown, fallback: string) {
  if (error instanceof AssessmentError) {
    return NextResponse.json({ error: error.message, ...error.details }, { status: error.status })
  }
  if (isSchemaMissing(error)) {
    console.error(
      `${fallback} The database is missing a table or column. Apply ` +
        'supabase/migrations/20261206_assessment_integrity.sql in the Supabase SQL editor, ' +
        'then run "npm run bank:seed -- --apply".',
      error,
    )
    return NextResponse.json(
      { error: 'Assessments are not available yet because the database setup is incomplete. Please try again later.' },
      { status: 503 },
    )
  }
  console.error(fallback, error)
  return NextResponse.json({ error: fallback }, { status: 500 })
}

/** Parses a JSON body, returning null when it is missing or malformed. */
export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json()
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}
