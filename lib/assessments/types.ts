import type { ProficiencyLevel, SkillId } from '@/lib/types'

/** Response shapes of the assessment API, shared by the routes and the UI. */

export type AssessmentMode = 'mcq' | 'practical'

export interface AssessmentCatalogEntry {
  skillId: SkillId
  level: ProficiencyLevel
  mode: AssessmentMode
  title: string
  durationMinutes: number
  passMark: number
  /** Enough approved questions (MCQ) or a working code runner (practical). */
  available: boolean
  hasOpenAttempt: boolean
  /** When the retake cooldown ends, if it is still running. */
  nextAttemptAt: string | null
}

export interface McqQuestion {
  id: string
  topic: string
  prompt: string
  options: string[]
}

export interface McqStartResponse {
  attempt: { id: string; startedAt: string; expiresAt: string; serverNow: string }
  assessment: {
    id: string
    title: string
    skillId: SkillId
    level: ProficiencyLevel
    passMark: number
    durationMinutes: number
  }
  questions: McqQuestion[]
}

export interface IssuedBadge {
  id: string
  skillId: SkillId
  level: ProficiencyLevel
  earnedAt: string
  badgeCode: string
}

export interface TopicResult {
  topic: string
  correct: number
  total: number
}

export interface McqReviewQuestion extends McqQuestion {
  explanation: string
  correctOption: number
  selectedOption: number
  isCorrect: boolean
}

export interface McqSubmitResponse {
  result: {
    id: string
    score: number
    passed: boolean
    correctCount: number
    totalCount: number
    passMark: number
    completedAt: string
  }
  badge?: IssuedBadge
  badgeError?: string
  topicResults: TopicResult[]
  /** Filled only when the attempt passed. */
  review: McqReviewQuestion[]
}

export interface PracticalSubmitResponse {
  result: {
    id: string
    score: number
    passed: boolean
    passedTests: number
    totalTests: number
    passMark: number
    completedAt: string
  }
  outcomes: Record<'passed' | 'wrong_answer' | 'runtime_error' | 'time_limit' | 'output_limit', number>
  badge?: IssuedBadge
  badgeError?: string
}

export interface VerificationRecord {
  badges: (IssuedBadge & { score: number | null })[]
  history: {
    id: string
    skillId: SkillId
    level: ProficiencyLevel
    mode: AssessmentMode
    score: number
    passed: boolean
    correctCount: number
    totalCount: number
    completedAt: string
  }[]
}
