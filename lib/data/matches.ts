import type { ProficiencyLevel, SkillId, TimeOfDay, User, Weekday } from '@/lib/types'
import { getSkill, PROFICIENCY_LEVELS } from './skills'
import { TEACHERS } from './teachers'

/**
 * Skill matching
 * ----------------
 * A match is "a person who can teach something I want to learn". Each match is
 * scored 0-100 from four signals:
 *
 *   learning fit   (40)  does their level cover the level I want to reach?
 *   reciprocity    (25)  can I teach them something they want to learn? (a real swap)
 *   availability   (25)  how many weekly day+time slots do we both have free?
 *   trust          (10)  their rating and whether the level is verified
 */

export const WEIGHTS = { learning: 40, reciprocity: 25, availability: 25, trust: 10 } as const

/** Fraction of the learning/reciprocity weight earned when the level is useful but short of the goal. */
const PARTIAL_FIT = 0.55
/** Number of shared weekly slots at which availability is considered fully satisfied. */
const FULL_AVAILABILITY_SLOTS = 3

export const WEEKDAYS: Weekday[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export interface AvailabilitySlot {
  day: Weekday
  time: TimeOfDay
}

export type LevelFit = 'full' | 'partial'

export interface ReciprocalOffer {
  /** Skill I can teach them. */
  skillId: SkillId
  /** Level I teach it at. */
  myLevel: ProficiencyLevel
  /** What they want to reach in it. */
  theirDesiredLevel: ProficiencyLevel
  fit: LevelFit
}

export interface ScoreBreakdown {
  learning: number
  reciprocity: number
  availability: number
  trust: number
}

export interface Match {
  /** Stable id: `${partner.id}:${learnSkillId}` */
  id: string
  partner: User
  /** Skill I would learn from them. */
  learnSkillId: SkillId
  /** Level they teach it at (self-declared). */
  partnerLevel: ProficiencyLevel
  /** Highest level they have passed an assessment for, if any. */
  partnerVerifiedLevel: ProficiencyLevel | null
  myCurrentLevel: ProficiencyLevel
  myDesiredLevel: ProficiencyLevel
  levelFit: LevelFit
  /** Best skill I can teach them in return; null when they want nothing I teach. */
  reciprocal: ReciprocalOffer | null
  sharedSlots: AvailabilitySlot[]
  score: number
  breakdown: ScoreBreakdown
  reasons: string[]
}

export function levelRank(level: ProficiencyLevel): number {
  return PROFICIENCY_LEVELS.indexOf(level) + 1
}

export function highestLevel(levels: ProficiencyLevel[]): ProficiencyLevel | null {
  if (levels.length === 0) return null
  return levels.reduce((best, level) => (levelRank(level) > levelRank(best) ? level : best))
}

/**
 * Can a teacher at `teaches` help a learner going from `current` to `desired`?
 * - 'full': teacher reaches the goal level
 * - 'partial': teacher is ahead of the learner but short of the goal
 * - null: teacher has nothing to add
 */
export function levelFit(teaches: ProficiencyLevel, current: ProficiencyLevel, desired: ProficiencyLevel): LevelFit | null {
  const t = levelRank(teaches)
  if (t >= levelRank(desired) && t >= levelRank(current)) return 'full'
  if (t > levelRank(current)) return 'partial'
  return null
}

/** Weekly day+time slots that both people marked as available. */
export function sharedAvailability(a: User, b: User): AvailabilitySlot[] {
  const slots: AvailabilitySlot[] = []
  for (const day of WEEKDAYS) {
    const mine = a.availability.byDay[day] ?? []
    const theirs = b.availability.byDay[day] ?? []
    for (const time of mine) {
      if (theirs.includes(time)) slots.push({ day, time })
    }
  }
  return slots
}

function bestReciprocal(me: User, partner: User): ReciprocalOffer | null {
  let best: ReciprocalOffer | null = null
  for (const goal of partner.learns) {
    const mine = me.teaches.find((t) => t.skillId === goal.skillId)
    if (!mine) continue
    const fit = levelFit(mine.selfDeclaredLevel, goal.currentLevel, goal.desiredLevel)
    if (!fit) continue
    const candidate: ReciprocalOffer = { skillId: goal.skillId, myLevel: mine.selfDeclaredLevel, theirDesiredLevel: goal.desiredLevel, fit }
    const better = !best
      || (candidate.fit === 'full' && best.fit === 'partial')
      || (candidate.fit === best.fit && levelRank(candidate.myLevel) > levelRank(best.myLevel))
    if (better) best = candidate
  }
  return best
}

/**
 * Find the people who can teach `user` something they want to learn,
 * ranked best-first. One entry per (partner, skill) pair.
 */
export function findMatches(user: User, candidates: User[] = TEACHERS): Match[] {
  const matches: Match[] = []

  for (const partner of candidates) {
    if (partner.id === user.id) continue

    const reciprocal = bestReciprocal(user, partner)
    const sharedSlots = sharedAvailability(user, partner)

    for (const goal of user.learns) {
      const teaching = partner.teaches.find((t) => t.skillId === goal.skillId)
      if (!teaching) continue
      const fit = levelFit(teaching.selfDeclaredLevel, goal.currentLevel, goal.desiredLevel)
      if (!fit) continue

      const verifiedLevel = highestLevel(teaching.verifiedLevels)
      const verifiedCoversGoal = verifiedLevel !== null && levelRank(verifiedLevel) >= levelRank(goal.desiredLevel)

      const breakdown: ScoreBreakdown = {
        learning: WEIGHTS.learning * (fit === 'full' ? 1 : PARTIAL_FIT),
        reciprocity: reciprocal ? WEIGHTS.reciprocity * (reciprocal.fit === 'full' ? 1 : PARTIAL_FIT) : 0,
        availability: WEIGHTS.availability * Math.min(sharedSlots.length, FULL_AVAILABILITY_SLOTS) / FULL_AVAILABILITY_SLOTS,
        trust: WEIGHTS.trust * (0.6 * (partner.rating / 5) + 0.4 * (verifiedCoversGoal ? 1 : 0)),
      }
      const score = Math.round(breakdown.learning + breakdown.reciprocity + breakdown.availability + breakdown.trust)

      const skillName = getSkill(goal.skillId).name
      const reasons: string[] = []
      reasons.push(fit === 'full'
        ? `Teaches ${skillName} at ${teaching.selfDeclaredLevel} level, which covers your ${goal.desiredLevel} goal.`
        : `Teaches ${skillName} at ${teaching.selfDeclaredLevel} level, a step ahead of you but short of your ${goal.desiredLevel} goal.`)
      reasons.push(reciprocal
        ? `Wants to learn ${getSkill(reciprocal.skillId).name}, which you teach at ${reciprocal.myLevel} level.`
        : 'Is not looking for a skill you teach, so this would be a one-way request.')
      reasons.push(sharedSlots.length > 0
        ? `${sharedSlots.length} shared weekly slot${sharedSlots.length === 1 ? '' : 's'}: ${sharedSlots.map((s) => `${s.day} ${s.time.toLowerCase()}`).join(', ')}.`
        : 'No shared weekly availability yet, so you would need to agree a time in messages.')
      reasons.push(verifiedCoversGoal
        ? `Verified up to ${verifiedLevel} in ${skillName}.`
        : `Not yet verified at ${goal.desiredLevel} level in ${skillName}.`)

      matches.push({
        id: `${partner.id}:${goal.skillId}`,
        partner,
        learnSkillId: goal.skillId,
        partnerLevel: teaching.selfDeclaredLevel,
        partnerVerifiedLevel: verifiedLevel,
        myCurrentLevel: goal.currentLevel,
        myDesiredLevel: goal.desiredLevel,
        levelFit: fit,
        reciprocal,
        sharedSlots,
        score,
        breakdown,
        reasons,
      })
    }
  }

  return matches.sort((a, b) => b.score - a.score || b.partner.rating - a.partner.rating || a.partner.name.localeCompare(b.partner.name))
}
