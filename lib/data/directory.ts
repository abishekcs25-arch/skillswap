import type { SupabaseClient } from '@supabase/supabase-js'
import { SKILLS } from './skills'
import type { Availability, LearningSkill, ProficiencyLevel, SkillId, TeachingSkill, User } from '@/lib/types'

/**
 * Turns the Supabase rows (profiles, user_skills, verifications, reviews,
 * sessions) into the `User` shape the matching, exchange, schedule and
 * messaging modules were built around.
 */

export interface ProfileRow {
  id: string
  full_name: string | null
  role: string | null
  city: string | null
  college: string | null
  headline: string | null
  bio: string | null
  availability: { byDay?: Availability['byDay'] } | null
  created_at?: string | null
  is_discoverable?: boolean | null
  notification_prefs?: Partial<NotificationPrefs> | null
  onboarding_completed?: boolean | null
}

export interface UserSkillRow {
  user_id: string
  skill_id: string
  skill_type: string
  proficiency_level: string | null
  desired_level: string | null
}

export interface VerificationRow {
  user_id: string
  skill_id: string
  level: string
  status: string
}

export interface ReviewRow {
  id: string
  exchange_request_id: string
  reviewer_id: string
  reviewee_id: string
  skill_id: string | null
  rating: number
  comment: string
  created_at: string
}

export interface DirectoryData {
  users: User[]
  reviews: ReviewRow[]
  /** False when the reviews table does not exist yet (migration not run). */
  reviewsAvailable: boolean
  discoverable: Record<string, boolean>
  notificationPrefs: Record<string, NotificationPrefs>
}

export interface NotificationPrefs {
  requests: boolean
  sessions: boolean
  messages: boolean
  assessments: boolean
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = { requests: true, sessions: true, messages: true, assessments: true }

const LEVELS: ProficiencyLevel[] = ['Beginner', 'Intermediate', 'Advanced']
const SKILL_IDS = new Set<string>(SKILLS.map((skill) => skill.id))

export function asLevel(value: string | null | undefined, fallback: ProficiencyLevel = 'Beginner'): ProficiencyLevel {
  const match = LEVELS.find((level) => level.toLowerCase() === (value ?? '').toLowerCase())
  return match ?? fallback
}

function isSkillId(value: string): value is SkillId {
  return SKILL_IDS.has(value)
}

export function averageRating(reviews: Pick<ReviewRow, 'rating'>[]): number {
  if (reviews.length === 0) return 0
  return Math.round((reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length) * 10) / 10
}

export function buildUsers(
  profiles: ProfileRow[],
  skills: UserSkillRow[],
  verifications: VerificationRow[],
  reviews: ReviewRow[],
  completedSessionCounts: Record<string, number>,
): User[] {
  return profiles.map((profile) => {
    const mine = skills.filter((skill) => skill.user_id === profile.id && isSkillId(skill.skill_id))
    const verified = verifications.filter((v) => v.user_id === profile.id && v.status === 'verified')
    const received = reviews.filter((review) => review.reviewee_id === profile.id)

    const teaches: TeachingSkill[] = mine
      .filter((skill) => skill.skill_type === 'teach')
      .map((skill) => ({
        skillId: skill.skill_id as SkillId,
        selfDeclaredLevel: asLevel(skill.proficiency_level),
        verifiedLevels: LEVELS.filter((level) =>
          verified.some((v) => v.skill_id === skill.skill_id && asLevel(v.level) === level),
        ),
      }))

    const learns: LearningSkill[] = mine
      .filter((skill) => skill.skill_type === 'learn')
      .map((skill) => {
        const current = asLevel(skill.proficiency_level)
        return {
          skillId: skill.skill_id as SkillId,
          currentLevel: current,
          desiredLevel: asLevel(skill.desired_level, current),
        }
      })

    return {
      id: profile.id,
      name: profile.full_name?.trim() || 'SkillSwap member',
      email: '',
      headline: profile.headline ?? '',
      college: profile.college ?? '',
      city: profile.city ?? '',
      bio: profile.bio ?? '',
      rating: averageRating(received),
      reviewCount: received.length,
      completedSessions: completedSessionCounts[profile.id] ?? 0,
      teaches,
      learns,
      availability: { byDay: profile.availability?.byDay ?? {} },
      role: profile.role === 'admin' ? 'admin' : 'member',
    }
  })
}

/** Load every member the signed-in user is allowed to see. */
export async function loadDirectory(supabase: SupabaseClient): Promise<DirectoryData> {
  const [profilesRes, skillsRes, verificationsRes, reviewsRes, sessionsRes] = await Promise.all([
    supabase.from('profiles').select('*'),
    supabase.from('user_skills').select('user_id, skill_id, skill_type, proficiency_level, desired_level'),
    supabase.from('verifications').select('user_id, skill_id, level, status'),
    supabase.from('reviews').select('*'),
    supabase.from('sessions').select('teacher_id, learner_id, status').eq('status', 'completed'),
  ])

  if (profilesRes.error) throw profilesRes.error
  if (skillsRes.error) throw skillsRes.error

  const reviewsAvailable = !reviewsRes.error
  const reviews = ((reviewsRes.data ?? []) as ReviewRow[]).map((review) => ({ ...review, created_at: new Date(review.created_at).toISOString() }))

  const completed: Record<string, number> = {}
  for (const row of (sessionsRes.data ?? []) as { teacher_id: string; learner_id: string }[]) {
    completed[row.teacher_id] = (completed[row.teacher_id] ?? 0) + 1
    completed[row.learner_id] = (completed[row.learner_id] ?? 0) + 1
  }

  const profiles = (profilesRes.data ?? []) as ProfileRow[]
  const discoverable: Record<string, boolean> = {}
  const notificationPrefs: Record<string, NotificationPrefs> = {}
  for (const profile of profiles) {
    discoverable[profile.id] = profile.is_discoverable !== false
    notificationPrefs[profile.id] = { ...DEFAULT_NOTIFICATION_PREFS, ...(profile.notification_prefs ?? {}) }
  }

  return {
    users: buildUsers(
      profiles,
      (skillsRes.data ?? []) as UserSkillRow[],
      (verificationsRes.data ?? []) as VerificationRow[],
      reviews,
      completed,
    ),
    reviews,
    reviewsAvailable,
    discoverable,
    notificationPrefs,
  }
}
