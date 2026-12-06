import type { ProficiencyLevel } from '@/lib/types'

/**
 * Assessment rules shared by the server and the UI.
 * The server is the only place these are enforced; the UI just displays them.
 */

/** Percentage required to earn a verification badge for a knowledge check. */
export const MCQ_PASS_MARK = 70

/** Questions drawn at random from the approved pool for each attempt. */
export const QUESTIONS_PER_ATTEMPT = 10

/** Minimum approved questions an assessment needs before members can take it. */
export const MIN_POOL_SIZE = QUESTIONS_PER_ATTEMPT

/** Time allowed per knowledge check, by level. */
export const MCQ_DURATION_MINUTES: Record<ProficiencyLevel, number> = {
  Beginner: 10,
  Intermediate: 12,
  Advanced: 15,
}

/** Extra seconds accepted after the timer ends, to allow for network delay. */
export const SUBMIT_GRACE_SECONDS = 60

/** Waiting time between two knowledge-check attempts at the same skill and level. */
export const MCQ_RETAKE_COOLDOWN_HOURS = 24

/** Waiting time between two practical submissions for the same challenge. */
export const PRACTICAL_RETAKE_COOLDOWN_MINUTES = 15

/** Practical submissions a member may make across all challenges per day. */
export const PRACTICAL_DAILY_LIMIT = 10

/** Suggested working time shown for each practical challenge, by level. */
export const PRACTICAL_DURATION_MINUTES: Record<ProficiencyLevel, number> = {
  Beginner: 30,
  Intermediate: 45,
  Advanced: 60,
}

/** Approved questions each knowledge check holds in the curated bank. */
export const BANK_QUESTIONS_PER_LEVEL = 20

/** Hidden test cases a practical solution must pass, as a percentage. */
export const PRACTICAL_PASS_MARK = 100

/** The student-facing name of each level. Levels double as difficulty tiers. */
export const LEVEL_DIFFICULTY: Record<ProficiencyLevel, 'Easy' | 'Moderate' | 'Difficult'> = {
  Beginner: 'Easy',
  Intermediate: 'Moderate',
  Advanced: 'Difficult',
}

export const LEVELS: ProficiencyLevel[] = ['Beginner', 'Intermediate', 'Advanced']

export function isProficiencyLevel(value: unknown): value is ProficiencyLevel {
  return value === 'Beginner' || value === 'Intermediate' || value === 'Advanced'
}
