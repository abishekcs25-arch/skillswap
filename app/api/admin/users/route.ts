import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAdmin } from '@/lib/supabase/require-user'
import { deleteAccount } from '@/lib/supabase/delete-account'

export interface AdminUserRow {
  id: string
  email: string
  fullName: string
  role: 'admin' | 'member'
  college: string
  city: string
  createdAt: string
  lastSignInAt: string | null
  onboardingCompleted: boolean
  teaches: number
  learns: number
  banned: boolean
}

/** Every account with its profile, for the admin console. */
export async function GET() {
  const guard = await requireAdmin()
  if (!guard.ok) return guard.response
  const admin = createAdminClient()

  const [authRes, profilesRes, skillsRes] = await Promise.all([
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    admin.from('profiles').select('id, full_name, role, college, city, created_at, onboarding_completed'),
    admin.from('user_skills').select('user_id, skill_type'),
  ])
  if (authRes.error) return NextResponse.json({ error: authRes.error.message }, { status: 500 })
  if (profilesRes.error) return NextResponse.json({ error: profilesRes.error.message }, { status: 500 })

  const profiles = new Map((profilesRes.data ?? []).map((row) => [row.id as string, row]))
  const skills = (skillsRes.data ?? []) as { user_id: string; skill_type: string }[]

  const users: AdminUserRow[] = authRes.data.users.map((user) => {
    const profile = profiles.get(user.id)
    const banned = Boolean(user.banned_until && new Date(user.banned_until) > new Date())
    return {
      id: user.id,
      email: user.email ?? '',
      fullName: (profile?.full_name as string | null) ?? '',
      role: profile?.role === 'admin' ? 'admin' : 'member',
      college: (profile?.college as string | null) ?? '',
      city: (profile?.city as string | null) ?? '',
      createdAt: user.created_at,
      lastSignInAt: user.last_sign_in_at ?? null,
      onboardingCompleted: Boolean(profile?.onboarding_completed),
      teaches: skills.filter((s) => s.user_id === user.id && s.skill_type === 'teach').length,
      learns: skills.filter((s) => s.user_id === user.id && s.skill_type === 'learn').length,
      banned,
    }
  })
  users.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return NextResponse.json({ users, me: guard.user.id })
}

/** Change a member's role, or suspend / restore their account. */
export async function PATCH(request: Request) {
  const guard = await requireAdmin()
  if (!guard.ok) return guard.response
  const body = (await request.json().catch(() => null)) as { id?: unknown; role?: unknown; suspended?: unknown } | null
  const id = typeof body?.id === 'string' ? body.id : null
  if (!id) return NextResponse.json({ error: 'Missing user id.' }, { status: 400 })
  if (id === guard.user.id) return NextResponse.json({ error: 'You cannot change your own access.' }, { status: 400 })
  const admin = createAdminClient()

  if (body?.role !== undefined) {
    if (body.role !== 'admin' && body.role !== 'member') return NextResponse.json({ error: 'Role must be admin or member.' }, { status: 400 })
    const { error } = await admin.from('profiles').update({ role: body.role }).eq('id', id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (body?.suspended !== undefined) {
    // Supabase blocks sign-in while banned; "none" lifts it.
    const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: body.suspended ? '876000h' : 'none' })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}

/** Permanently delete an account and everything linked to it. */
export async function DELETE(request: Request) {
  const guard = await requireAdmin()
  if (!guard.ok) return guard.response
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing user id.' }, { status: 400 })
  if (id === guard.user.id) return NextResponse.json({ error: 'Delete your own account from Settings instead.' }, { status: 400 })
  const { error } = await deleteAccount(id)
  if (error) return NextResponse.json({ error }, { status: 500 })
  return NextResponse.json({ ok: true })
}

