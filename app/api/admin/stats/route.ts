import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAdmin } from '@/lib/supabase/require-user'
import { SKILLS } from '@/lib/data/skills'

const DAY = 24 * 60 * 60 * 1000

export interface AdminStats {
  members: number
  newMembers30d: number
  admins: number
  sessionsThisMonth: number
  completedSessions: number
  exchanges: { pending: number; accepted: number; completed: number; other: number }
  passRate: number | null
  attempts: number
  reviews: number
  averageRating: number | null
  daily: { date: string; sessions: number; signups: number }[]
  questionBank: { skill: string; questions: number; approved: number }[]
  recent: { kind: 'signup' | 'exchange' | 'assessment' | 'review'; label: string; detail: string; at: string }[]
}

const skillName = (id: unknown) => SKILLS.find((skill) => skill.id === id)?.name ?? 'Skill'

/** Platform-wide numbers for the admin dashboard. */
export async function GET(request: Request) {
  const guard = await requireAdmin()
  if (!guard.ok) return guard.response
  const days = Math.min(90, Math.max(7, Number(new URL(request.url).searchParams.get('days')) || 14))
  const admin = createAdminClient()

  const [profiles, sessions, exchanges, results, reviews, questions, assessments] = await Promise.all([
    admin.from('profiles').select('id, full_name, role, created_at'),
    admin.from('sessions').select('id, status, starts_at'),
    admin.from('exchange_requests').select('id, status, skill_id, created_at, requester_id'),
    admin.from('assessment_results').select('id, passed, completed_at, created_at, assessment_id, user_id'),
    admin.from('reviews').select('id, rating, created_at, reviewee_id'),
    admin.from('questions').select('id, assessment_id, status'),
    admin.from('assessments').select('id, skill_id'),
  ])
  const failed = [profiles, sessions, exchanges].find((res) => res.error)
  if (failed?.error) return NextResponse.json({ error: failed.error.message }, { status: 500 })

  const now = Date.now()
  const today = new Date()
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).getTime()
  const people = profiles.data ?? []
  const nameOf = (id: unknown) => (people.find((p) => p.id === id)?.full_name as string | null) || 'A member'
  const sessionRows = sessions.data ?? []
  const exchangeRows = exchanges.data ?? []
  const resultRows = results.error ? [] : results.data ?? []
  const reviewRows = reviews.error ? [] : reviews.data ?? []

  const daily = Array.from({ length: days }, (_, index) => {
    const key = new Date(now - (days - 1 - index) * DAY).toISOString().slice(0, 10)
    return {
      date: key,
      sessions: sessionRows.filter((s) => String(s.starts_at).slice(0, 10) === key && s.status !== 'cancelled').length,
      signups: people.filter((p) => String(p.created_at).slice(0, 10) === key).length,
    }
  })

  const skillOf = new Map((assessments.data ?? []).map((a) => [a.id as string, a.skill_id as string]))
  const questionBank = SKILLS.map((skill) => {
    const mine = (questions.data ?? []).filter((q) => skillOf.get(q.assessment_id as string) === skill.id)
    return {
      skill: skill.name,
      questions: mine.length,
      approved: mine.filter((q) => q.status === 'approved' || q.status === 'published').length,
    }
  })
    .filter((row) => row.questions > 0)
    .sort((a, b) => b.questions - a.questions)

  const passed = resultRows.filter((r) => r.passed).length
  const recent: AdminStats['recent'] = [
    ...people.map((p) => ({ kind: 'signup' as const, label: 'New member joined', detail: (p.full_name as string | null) || 'Unnamed member', at: String(p.created_at ?? '') })),
    ...exchangeRows.map((e) => ({ kind: 'exchange' as const, label: `Exchange request · ${e.status}`, detail: `${nameOf(e.requester_id)} · ${skillName(e.skill_id)}`, at: String(e.created_at ?? '') })),
    ...resultRows.map((r) => ({ kind: 'assessment' as const, label: r.passed ? 'Assessment passed' : 'Assessment attempted', detail: `${nameOf(r.user_id)} · ${skillName(skillOf.get(r.assessment_id as string))}`, at: String(r.completed_at ?? r.created_at ?? '') })),
    ...reviewRows.map((r) => ({ kind: 'review' as const, label: `New ${r.rating}-star review`, detail: `For ${nameOf(r.reviewee_id)}`, at: String(r.created_at ?? '') })),
  ]
    .filter((item) => item.at)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 8)

  const stats: AdminStats = {
    members: people.length,
    newMembers30d: people.filter((p) => now - new Date(String(p.created_at)).getTime() < 30 * DAY).length,
    admins: people.filter((p) => p.role === 'admin').length,
    sessionsThisMonth: sessionRows.filter((s) => new Date(String(s.starts_at)).getTime() >= monthStart && s.status !== 'cancelled').length,
    completedSessions: sessionRows.filter((s) => s.status === 'completed').length,
    exchanges: {
      pending: exchangeRows.filter((e) => e.status === 'pending').length,
      accepted: exchangeRows.filter((e) => e.status === 'accepted').length,
      completed: exchangeRows.filter((e) => e.status === 'completed').length,
      other: exchangeRows.filter((e) => e.status === 'rejected' || e.status === 'cancelled').length,
    },
    passRate: resultRows.length ? Math.round((passed / resultRows.length) * 100) : null,
    attempts: resultRows.length,
    reviews: reviewRows.length,
    averageRating: reviewRows.length
      ? Math.round((reviewRows.reduce((sum, r) => sum + Number(r.rating), 0) / reviewRows.length) * 10) / 10
      : null,
    daily,
    questionBank,
    recent,
  }
  return NextResponse.json(stats)
}
