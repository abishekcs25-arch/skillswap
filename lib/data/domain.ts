import type { ProficiencyLevel, SkillId } from '@/lib/types'

export type AssessmentMode = 'mcq' | 'practical'

export interface AssessmentQuestion {
  id: string
  skillId: SkillId
  level: ProficiencyLevel
  topic: string
  prompt: string
  options: [string, string, string, string]
  answer: number // 0..3 index into options
  explanation: string
}

export interface PracticalChallenge {
  id: string
  skillId: SkillId
  level: ProficiencyLevel
  title: string
  prompt: string
  sampleInput: string
  sampleOutput: string
  starterCode: Record<'Java' | 'Python' | 'C++', string>
  simulatedPassScore: number
  rubricTopics: string[]
}

export interface VerificationBadge {
  id: string
  skillId: SkillId
  level: ProficiencyLevel
  score: number
  earnedAt: string
  badgeCode: string
}

export interface AssessmentAttemptRecord {
  id: string
  skillId: SkillId
  level: ProficiencyLevel
  mode: AssessmentMode
  score: number
  passed: boolean
  date: string
  correctCount: number
  totalCount: number
  badgeId?: string
  topicBreakdown?: {
    topic: string
    passed: boolean
  }[]
}

export interface PersistedAssessmentState {
  badges: VerificationBadge[]
  history: AssessmentAttemptRecord[]
}

export const ASSESSMENT_PASS_THRESHOLD = 70
export const DEFAULT_MCQ_DURATION_SECONDS = 300