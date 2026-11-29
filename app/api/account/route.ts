import { NextResponse } from 'next/server'
import { deleteAccount } from '@/lib/supabase/delete-account'
import { requireUser } from '@/lib/supabase/require-user'

/** Delete the signed-in member's own account. The Settings page confirms first. */
export async function DELETE() {
  const guard = await requireUser()
  if (!guard.ok) return guard.response
  const { error } = await deleteAccount(guard.user.id)
  if (error) return NextResponse.json({ error }, { status: 500 })
  return NextResponse.json({ ok: true })
}
