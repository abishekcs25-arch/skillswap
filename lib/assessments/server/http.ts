import 'server-only'
import { NextResponse } from 'next/server'
import { AssessmentError } from './service'

/** Turns service errors into JSON responses without leaking internals. */
export function toErrorResponse(error: unknown, fallback: string) {
  if (error instanceof AssessmentError) {
    return NextResponse.json({ error: error.message, ...error.details }, { status: error.status })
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
