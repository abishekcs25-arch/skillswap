import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSkill } from '@/lib/data/skills'
import type { ProficiencyLevel, SkillId } from '@/lib/types'
import { LEVEL_DIFFICULTY, MCQ_DURATION_MINUTES, MCQ_PASS_MARK, isProficiencyLevel } from '@/lib/assessments/config'
import { checkQuestion, normaliseText, type QuestionDraft } from '@/lib/assessments/question-rules'
import { AssessmentError, isSkillId } from './service'

type Admin = ReturnType<typeof createAdminClient>

/** Finds the knowledge check for a skill and level, creating it if needed. */
async function ensureMcqAssessment(admin: Admin, skillId: SkillId, level: ProficiencyLevel) {
  const { data: existing, error } = await admin
    .from('assessments')
    .select('id')
    .eq('skill_id', skillId)
    .eq('level', level)
    .eq('mode', 'mcq')
    .maybeSingle()
  if (error) throw error
  if (existing) return existing.id as string

  const { data: created, error: createError } = await admin
    .from('assessments')
    .insert({
      skill_id: skillId,
      level,
      mode: 'mcq',
      title: `${getSkill(skillId).name} ${level} Knowledge Check (${LEVEL_DIFFICULTY[level]})`,
      duration_minutes: MCQ_DURATION_MINUTES[level],
      pass_mark: MCQ_PASS_MARK,
      status: 'published',
    })
    .select('id')
    .single()
  if (createError || !created) throw createError ?? new Error('Assessment insert returned no row.')
  return created.id as string
}

/** Validates an admin-approved question and stores it with its answer key. */
export async function saveApprovedQuestion(skillId: unknown, level: unknown, raw: unknown) {
  if (!isSkillId(skillId) || !isProficiencyLevel(level)) throw new AssessmentError(400, 'Choose a valid skill and level.')
  const draft = (raw ?? {}) as Partial<QuestionDraft>
  const problems = checkQuestion(draft)
  if (problems.length > 0) throw new AssessmentError(400, problems.join(' '), { problems })

  const admin = createAdminClient()
  const assessmentId = await ensureMcqAssessment(admin, skillId, level)

  // Refuse exact or near-exact duplicates of a question already in this assessment.
  const { data: existing, error: existingError } = await admin
    .from('questions')
    .select('prompt')
    .eq('assessment_id', assessmentId)
    .neq('status', 'rejected')
  if (existingError) throw existingError
  const prompt = draft.prompt!.trim()
  if ((existing ?? []).some((q) => normaliseText(q.prompt as string) === normaliseText(prompt))) {
    throw new AssessmentError(409, 'This question is already in the bank for this skill and level.')
  }

  const { data: question, error: questionError } = await admin
    .from('questions')
    .insert({
      assessment_id: assessmentId,
      topic: draft.topic!.trim(),
      prompt,
      options: draft.options!.map((o) => o.trim()),
      explanation: draft.explanation!.trim(),
      source: 'admin',
      status: 'approved',
    })
    .select('id')
    .single()
  if (questionError || !question) throw questionError ?? new Error('Question insert returned no row.')

  const { error: keyError } = await admin
    .from('answer_keys')
    .insert({ question_id: question.id, correct_option: draft.correctOption })
  if (keyError) {
    // Never leave an approved question without an answer key.
    await admin.from('questions').delete().eq('id', question.id)
    throw keyError
  }
  return { id: question.id as string }
}

/** Approved-question counts per skill and level, for the admin editor. */
export async function getBankCounts() {
  const admin = createAdminClient()
  const { data: assessments, error } = await admin
    .from('assessments')
    .select('id, skill_id, level')
    .eq('mode', 'mcq')
  if (error) throw error
  const counts: Record<string, number> = {}
  for (const a of assessments ?? []) {
    const { count, error: countError } = await admin
      .from('questions')
      .select('id', { count: 'exact', head: true })
      .eq('assessment_id', a.id)
      .eq('status', 'approved')
    if (countError) throw countError
    counts[`${a.skill_id}:${a.level}`] = count ?? 0
  }
  return counts
}
