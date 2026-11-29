import 'server-only'
import { NextResponse } from 'next/server'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

type Guard =
  | { ok: true; user: User; role: 'admin' | 'member' }
  | { ok: false; response: NextResponse }

/** Resolve the signed-in user from the request cookies, plus their role. */
export async function requireUser(): Promise<Guard> {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    return { ok: false, response: NextResponse.json({ error: 'Log in to continue.' }, { status: 401 }) }
  }
  const { data: profile } = await createAdminClient().from('profiles').select('role').eq('id', user.id).maybeSingle()
  return { ok: true, user, role: profile?.role === 'admin' ? 'admin' : 'member' }
}

/** Like requireUser, but only lets admins through. */
export async function requireAdmin(): Promise<Guard> {
  const guard = await requireUser()
  if (!guard.ok) return guard
  if (guard.role !== 'admin') {
    return { ok: false, response: NextResponse.json({ error: 'Admins only.' }, { status: 403 }) }
  }
  return guard
}
