import 'server-only'
import { randomInt } from 'node:crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { SKILLS } from '@/lib/data/skills'
import type { ProficiencyLevel, SkillId } from '@/lib/types'
import {
  MCQ_RETAKE_COOLDOWN_HOURS,
  MIN_POOL_SIZE,
  PRACTICAL_DAILY_LIMIT,
  PRACTICAL_RETAKE_COOLDOWN_MINUTES,
  QUESTIONS_PER_ATTEMPT,
  SUBMIT_GRACE_SECONDS,
  isProficiencyLevel,
} from '@/lib/assessments/config'
import { PRACTICAL_SKILLS, getPracticalChallenge } from '@/lib/assessments/practical-challenges'
import { getHiddenTests } from './practical-tests'
import { SandboxUnavailableError, isSandboxConfigured, runPythonAgainstTests } from './python-runner'
import type {
  AssessmentCatalogEntry,
  McqStartResponse,
  McqSubmitResponse,
  PracticalSubmitResponse,
  TopicResult,
  VerificationRecord,
} from '@/lib/assessments/types'

type Admin = ReturnType<typeof createAdminClient>
type Mode = 'mcq' | 'practical'

interface AssessmentRow {
  id: string
  skill_id: SkillId
  title: string
  level: ProficiencyLevel
  mode: Mode
  duration_minutes: number
  pass_mark: number
  status: string
}

interface AttemptRow {
  id: string
  user_id: string
  assessment_id: string
  question_ids: string[]
  status: 'in_progress' | 'submitted' | 'expired' | 'failed'
  started_at: string
  expires_at: string
}

/** An error with an HTTP status and a message that is safe to show members. */
export class AssessmentError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details?: Record<string, unknown>
  ) {
    super(message)
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SKILL_IDS = new Set<string>(SKILLS.map((s) => s.id))
const ASSESSMENT_COLUMNS = 'id, skill_id, title, level, mode, duration_minutes, pass_mark, status'
const ATTEMPT_COLUMNS = 'id, user_id, assessment_id, question_ids, status, started_at, expires_at'
const UNIQUE_VIOLATION = '23505'

export const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value)
export const isSkillId = (value: unknown): value is SkillId => typeof value === 'string' && SKILL_IDS.has(value)

const nowIso = () => new Date().toISOString()
const addMs = (iso: string, ms: number) => new Date(new Date(iso).getTime() + ms).toISOString()

/** Unbiased Fisher-Yates shuffle using a cryptographic random source. */
function shuffle<T>(items: T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

function badgeCode(skillId: string, level: string, verificationId: string) {
  return `VER-${skillId.toUpperCase()}-${level.slice(0, 3).toUpperCase()}-${verificationId.slice(0, 8).toUpperCase()}`
}

/** PostgREST caps each response (1,000 rows by default), so read in pages. */
async function selectAllIds(admin: Admin, table: string, column: string, filter: (q: any) => any) {
  const rows: Record<string, string>[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await filter(admin.from(table).select(column)).range(from, from + 999)
    if (error) throw error
    rows.push(...((data ?? []) as Record<string, string>[]))
    if (!data || data.length < 1000) return rows
  }
}

async function findAssessment(admin: Admin, skillId: SkillId, level: ProficiencyLevel, mode: Mode) {
  const { data, error } = await admin
    .from('assessments')
    .select(ASSESSMENT_COLUMNS)
    .eq('skill_id', skillId)
    .eq('level', level)
    .eq('mode', mode)
    .eq('status', 'published')
    .maybeSingle()
  if (error) throw error
  return data as AssessmentRow | null
}

/** Close attempts whose time (plus grace) ran out without a submission. */
async function expireStaleAttempts(admin: Admin, userId: string) {
  const cutoff = new Date(Date.now() - SUBMIT_GRACE_SECONDS * 1000).toISOString()
  const { error } = await admin
    .from('assessment_attempts')
    .update({ status: 'expired' })
    .eq('user_id', userId)
    .eq('status', 'in_progress')
    .lt('expires_at', cutoff)
  if (error) throw error
}

async function issueVerification(admin: Admin, userId: string, assessment: AssessmentRow, resultId: string) {
  const { data, error } = await admin
    .from('verifications')
    .upsert(
      {
        user_id: userId,
        skill_id: assessment.skill_id,
        level: assessment.level,
        assessment_result_id: resultId,
        status: 'verified',
        verified_at: nowIso(),
      },
      { onConflict: 'user_id,skill_id,level' }
    )
    .select('id, skill_id, level, verified_at')
    .single()
  if (error || !data) {
    console.error('Verification upsert failed:', error)
    return undefined
  }
  return {
    id: data.id as string,
    skillId: data.skill_id as SkillId,
    level: data.level as ProficiencyLevel,
    earnedAt: (data.verified_at as string) ?? nowIso(),
    badgeCode: badgeCode(data.skill_id, data.level, data.id),
  }
}

async function saveResult(
  admin: Admin,
  userId: string,
  assessment: AssessmentRow,
  startedAt: string,
  correct: number,
  total: number
) {
  const score = total > 0 ? Math.round((correct / total) * 100) : 0
  const passed = score >= assessment.pass_mark
  const { data, error } = await admin
    .from('assessment_results')
    .insert({
      assessment_id: assessment.id,
      user_id: userId,
      score,
      passed,
      started_at: startedAt,
      correct_count: correct,
      total_count: total,
    })
    .select('id, completed_at')
    .single()
  if (error || !data) throw error ?? new Error('Result insert returned no row.')
  return { id: data.id as string, completedAt: data.completed_at as string, score, passed }
}

async function markAttempt(admin: Admin, attemptId: string, patch: Record<string, unknown>) {
  const { error } = await admin.from('assessment_attempts').update(patch).eq('id', attemptId)
  if (error) console.error('Attempt update failed:', error)
}

// ---------------------------------------------------------------------------
// Catalog: what the signed-in member can take right now.
// ---------------------------------------------------------------------------
export async function getCatalog(userId: string): Promise<{
  entries: AssessmentCatalogEntry[]
  practicalEnabled: boolean
}> {
  const admin = createAdminClient()
  await expireStaleAttempts(admin, userId)

  const { data: assessments, error } = await admin
    .from('assessments')
    .select(ASSESSMENT_COLUMNS)
    .eq('status', 'published')
  if (error) throw error

  const approved = await selectAllIds(admin, 'questions', 'assessment_id', (q) => q.eq('status', 'approved'))
  const poolSize = new Map<string, number>()
  for (const row of approved) poolSize.set(row.assessment_id, (poolSize.get(row.assessment_id) ?? 0) + 1)

  const since = new Date(Date.now() - MCQ_RETAKE_COOLDOWN_HOURS * 3600 * 1000).toISOString()
  const { data: attempts, error: attemptsError } = await admin
    .from('assessment_attempts')
    .select('assessment_id, status, started_at, expires_at')
    .eq('user_id', userId)
    .gte('started_at', since)
    .order('started_at', { ascending: false })
  if (attemptsError) throw attemptsError

  const practicalEnabled = isSandboxConfigured()
  const entries: AssessmentCatalogEntry[] = []
  for (const a of (assessments ?? []) as AssessmentRow[]) {
    const mine = (attempts ?? []).filter((t) => t.assessment_id === a.id)
    const open = mine.find((t) => t.status === 'in_progress')
    const cooldownMs =
      a.mode === 'mcq' ? MCQ_RETAKE_COOLDOWN_HOURS * 3600 * 1000 : PRACTICAL_RETAKE_COOLDOWN_MINUTES * 60 * 1000
    const last = mine.find((t) => t.status === 'submitted' || t.status === 'expired')
    const availableAt = last ? addMs(last.started_at, cooldownMs) : null
    const available =
      a.mode === 'mcq'
        ? (poolSize.get(a.id) ?? 0) >= MIN_POOL_SIZE
        : practicalEnabled && Boolean(getPracticalChallenge(a.skill_id, a.level))
    entries.push({
      skillId: a.skill_id,
      level: a.level,
      mode: a.mode,
      title: a.title,
      durationMinutes: a.duration_minutes,
      passMark: a.pass_mark,
      available,
      hasOpenAttempt: Boolean(open),
      nextAttemptAt: !open && availableAt && availableAt > nowIso() ? availableAt : null,
    })
  }
  return { entries, practicalEnabled }
}

// ---------------------------------------------------------------------------
// Knowledge check (MCQ)
// ---------------------------------------------------------------------------
async function loadAttemptQuestions(admin: Admin, attempt: AttemptRow) {
  const { data, error } = await admin
    .from('questions')
    .select('id, topic, prompt, options')
    .in('id', attempt.question_ids)
  if (error) throw error
  const byId = new Map((data ?? []).map((q) => [q.id as string, q]))
  return attempt.question_ids
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((q) => ({ id: q!.id as string, topic: q!.topic as string, prompt: q!.prompt as string, options: q!.options as string[] }))
}

function startResponse(assessment: AssessmentRow, attempt: AttemptRow, questions: McqStartResponse['questions']): McqStartResponse {
  return {
    attempt: { id: attempt.id, startedAt: attempt.started_at, expiresAt: attempt.expires_at, serverNow: nowIso() },
    assessment: {
      id: assessment.id,
      title: assessment.title,
      skillId: assessment.skill_id,
      level: assessment.level,
      passMark: assessment.pass_mark,
      durationMinutes: assessment.duration_minutes,
    },
    questions,
  }
}

export async function startMcqAttempt(
  userId: string,
  skillId: unknown,
  level: unknown,
  retried = false
): Promise<McqStartResponse> {
  if (!isSkillId(skillId) || !isProficiencyLevel(level)) {
    throw new AssessmentError(400, 'Choose a valid skill and level.')
  }
  const admin = createAdminClient()
  const assessment = await findAssessment(admin, skillId, level, 'mcq')
  if (!assessment) {
    throw new AssessmentError(404, 'There is no published knowledge check for this skill and level yet.')
  }

  await expireStaleAttempts(admin, userId)

  // Resume an attempt that is still running (for example after a page refresh).
  const { data: openRow } = await admin
    .from('assessment_attempts')
    .select(ATTEMPT_COLUMNS)
    .eq('user_id', userId)
    .eq('assessment_id', assessment.id)
    .eq('status', 'in_progress')
    .maybeSingle()
  if (openRow) {
    const attempt = openRow as AttemptRow
    return startResponse(assessment, attempt, await loadAttemptQuestions(admin, attempt))
  }

  // Enforce the retake cooldown. Expired (abandoned) attempts count, so
  // nobody can preview questions and walk away to retry immediately.
  const since = new Date(Date.now() - MCQ_RETAKE_COOLDOWN_HOURS * 3600 * 1000).toISOString()
  const { data: recent, error: recentError } = await admin
    .from('assessment_attempts')
    .select('started_at')
    .eq('user_id', userId)
    .eq('assessment_id', assessment.id)
    .in('status', ['submitted', 'expired'])
    .gte('started_at', since)
    .order('started_at', { ascending: false })
    .limit(1)
  if (recentError) throw recentError
  if (recent && recent.length > 0) {
    const retryAt = addMs(recent[0].started_at, MCQ_RETAKE_COOLDOWN_HOURS * 3600 * 1000)
    throw new AssessmentError(429, `You can retake this assessment after ${MCQ_RETAKE_COOLDOWN_HOURS} hours.`, { retryAt })
  }

  const pool = await selectAllIds(admin, 'questions', 'id', (q) =>
    q.eq('assessment_id', assessment.id).eq('status', 'approved')
  )
  if (pool.length < MIN_POOL_SIZE) {
    throw new AssessmentError(404, 'This assessment does not have enough approved questions yet.')
  }
  const questionIds = shuffle(pool.map((r) => r.id)).slice(0, QUESTIONS_PER_ATTEMPT)

  const startedAt = nowIso()
  const { data: inserted, error: insertError } = await admin
    .from('assessment_attempts')
    .insert({
      user_id: userId,
      assessment_id: assessment.id,
      question_ids: questionIds,
      status: 'in_progress',
      started_at: startedAt,
      expires_at: addMs(startedAt, assessment.duration_minutes * 60 * 1000),
    })
    .select(ATTEMPT_COLUMNS)
    .single()

  if (insertError?.code === UNIQUE_VIOLATION && !retried) {
    // A parallel request opened the attempt first; resume that one.
    return startMcqAttempt(userId, skillId, level, true)
  }
  if (insertError || !inserted) throw insertError ?? new Error('Attempt insert returned no row.')

  const attempt = inserted as AttemptRow
  return startResponse(assessment, attempt, await loadAttemptQuestions(admin, attempt))
}

export async function submitMcqAttempt(userId: string, attemptId: unknown, rawAnswers: unknown): Promise<McqSubmitResponse> {
  if (!isUuid(attemptId) || !Array.isArray(rawAnswers)) {
    throw new AssessmentError(400, 'Invalid assessment submission.')
  }
  const admin = createAdminClient()

  const { data: attemptRow, error: attemptError } = await admin
    .from('assessment_attempts')
    .select(ATTEMPT_COLUMNS)
    .eq('id', attemptId)
    .eq('user_id', userId)
    .maybeSingle()
  if (attemptError) throw attemptError
  if (!attemptRow) throw new AssessmentError(404, 'This attempt was not found.')
  const attempt = attemptRow as AttemptRow
  if (attempt.status === 'submitted') throw new AssessmentError(409, 'This attempt has already been submitted.')
  if (attempt.status !== 'in_progress') throw new AssessmentError(410, 'This attempt has expired.')

  // Validate answers against the questions this attempt was actually given.
  const allowed = new Set(attempt.question_ids)
  const selected = new Map<string, number>()
  for (const answer of rawAnswers as { questionId?: unknown; selectedOption?: unknown }[]) {
    if (
      !answer ||
      !isUuid(answer.questionId) ||
      !allowed.has(answer.questionId) ||
      selected.has(answer.questionId) ||
      !Number.isInteger(answer.selectedOption) ||
      (answer.selectedOption as number) < -1 ||
      (answer.selectedOption as number) > 3
    ) {
      throw new AssessmentError(400, 'One or more answers are invalid.')
    }
    selected.set(answer.questionId, answer.selectedOption as number)
  }

  // Atomically claim the attempt: only one request can move it out of
  // in_progress, and only before the deadline (plus grace) has passed.
  const deadline = new Date(Date.now() - SUBMIT_GRACE_SECONDS * 1000).toISOString()
  const { data: claimed, error: claimError } = await admin
    .from('assessment_attempts')
    .update({ status: 'submitted', submitted_at: nowIso() })
    .eq('id', attempt.id)
    .eq('status', 'in_progress')
    .gte('expires_at', deadline)
    .select('id')
  if (claimError) throw claimError
  if (!claimed || claimed.length === 0) {
    await admin.from('assessment_attempts').update({ status: 'expired' }).eq('id', attempt.id).eq('status', 'in_progress')
    throw new AssessmentError(410, 'Time is up for this attempt, so it could not be submitted.')
  }

  try {
    const { data: assessmentRow, error: assessmentError } = await admin
      .from('assessments')
      .select(ASSESSMENT_COLUMNS)
      .eq('id', attempt.assessment_id)
      .single()
    if (assessmentError || !assessmentRow) throw assessmentError
    const assessment = assessmentRow as AssessmentRow

    const [{ data: questions, error: qError }, { data: keys, error: kError }] = await Promise.all([
      admin.from('questions').select('id, topic, prompt, options, explanation').in('id', attempt.question_ids),
      admin.from('answer_keys').select('question_id, correct_option').in('question_id', attempt.question_ids),
    ])
    if (qError || kError) throw qError ?? kError
    const keyMap = new Map((keys ?? []).map((k) => [k.question_id as string, k.correct_option as number]))
    const questionMap = new Map((questions ?? []).map((q) => [q.id as string, q]))
    if (questionMap.size !== attempt.question_ids.length || keyMap.size !== attempt.question_ids.length) {
      throw new Error(`Answer key incomplete for attempt ${attempt.id}`)
    }

    const graded = attempt.question_ids.map((id) => {
      const q = questionMap.get(id)!
      const correctOption = keyMap.get(id)!
      const selectedOption = selected.get(id) ?? -1
      return {
        id,
        topic: q.topic as string,
        prompt: q.prompt as string,
        options: q.options as string[],
        explanation: (q.explanation as string) ?? '',
        correctOption,
        selectedOption,
        isCorrect: selectedOption === correctOption,
      }
    })
    const correct = graded.filter((g) => g.isCorrect).length
    const result = await saveResult(admin, userId, assessment, attempt.started_at, correct, graded.length)

    const { error: answersError } = await admin.from('answers').insert(
      graded.map((g) => ({
        result_id: result.id,
        question_id: g.id,
        selected_option: g.selectedOption,
        is_correct: g.isCorrect,
      }))
    )
    if (answersError) console.error('Answer rows insert failed:', answersError)

    const badge = result.passed ? await issueVerification(admin, userId, assessment, result.id) : undefined
    await markAttempt(admin, attempt.id, { result_id: result.id })

    const topics = new Map<string, TopicResult>()
    for (const g of graded) {
      const t = topics.get(g.topic) ?? { topic: g.topic, correct: 0, total: 0 }
      t.total += 1
      if (g.isCorrect) t.correct += 1
      topics.set(g.topic, t)
    }

    return {
      result: {
        id: result.id,
        score: result.score,
        passed: result.passed,
        correctCount: correct,
        totalCount: graded.length,
        passMark: assessment.pass_mark,
        completedAt: result.completedAt,
      },
      badge,
      badgeError: result.passed && !badge ? 'Your pass was saved, but the badge could not be issued. Please contact an admin.' : undefined,
      topicResults: Array.from(topics.values()),
      // Correct answers are revealed only after a pass, so the question pool
      // cannot be harvested by failing on purpose.
      review: result.passed ? graded : [],
    }
  } catch (error) {
    await markAttempt(admin, attempt.id, { status: 'failed' })
    throw error
  }
}

// ---------------------------------------------------------------------------
// Practical challenge
// ---------------------------------------------------------------------------
export async function submitPractical(
  userId: string,
  skillId: unknown,
  level: unknown,
  code: unknown
): Promise<PracticalSubmitResponse> {
  if (!isSkillId(skillId) || !isProficiencyLevel(level)) {
    throw new AssessmentError(400, 'Choose a valid skill and level.')
  }
  if (typeof code !== 'string' || code.trim().length === 0 || code.length > 20_000) {
    throw new AssessmentError(400, 'Submit between 1 and 20,000 characters of code.')
  }
  if (!PRACTICAL_SKILLS.includes(skillId)) {
    throw new AssessmentError(400, 'Practical evaluation is not available for this skill.')
  }
  const challenge = getPracticalChallenge(skillId, level)
  if (!challenge) throw new AssessmentError(404, 'There is no practical challenge for this level yet.')
  if (!isSandboxConfigured()) {
    throw new AssessmentError(503, 'Practical evaluation is not available on this server yet.')
  }

  const admin = createAdminClient()
  const assessment = await findAssessment(admin, skillId, level, 'practical')
  if (!assessment) throw new AssessmentError(404, 'This practical challenge is not published yet.')

  await expireStaleAttempts(admin, userId)

  // Per-challenge cooldown and a daily cap across all practical challenges.
  // Each submission starts a paid microVM, so both limits are enforced here.
  const { data: practicalIds, error: idsError } = await admin.from('assessments').select('id').eq('mode', 'practical')
  if (idsError) throw idsError
  const dayAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString()
  const { data: recent, error: recentError } = await admin
    .from('assessment_attempts')
    .select('assessment_id, started_at, status')
    .eq('user_id', userId)
    .in('assessment_id', (practicalIds ?? []).map((r) => r.id))
    .in('status', ['submitted', 'in_progress'])
    .gte('started_at', dayAgo)
    .order('started_at', { ascending: false })
  if (recentError) throw recentError
  if ((recent ?? []).length >= PRACTICAL_DAILY_LIMIT) {
    throw new AssessmentError(429, `You have reached today's limit of ${PRACTICAL_DAILY_LIMIT} practical submissions.`)
  }
  const lastHere = (recent ?? []).find((r) => r.assessment_id === assessment.id)
  const cooldownMs = PRACTICAL_RETAKE_COOLDOWN_MINUTES * 60 * 1000
  if (lastHere && new Date(lastHere.started_at).getTime() + cooldownMs > Date.now()) {
    throw new AssessmentError(429, `Please wait ${PRACTICAL_RETAKE_COOLDOWN_MINUTES} minutes between submissions.`, {
      retryAt: addMs(lastHere.started_at, cooldownMs),
    })
  }

  // The open-attempt unique index guarantees one running evaluation per challenge.
  const startedAt = nowIso()
  const { data: attemptRow, error: attemptError } = await admin
    .from('assessment_attempts')
    .insert({
      user_id: userId,
      assessment_id: assessment.id,
      status: 'in_progress',
      started_at: startedAt,
      expires_at: addMs(startedAt, 2 * 60 * 1000),
    })
    .select('id')
    .single()
  if (attemptError?.code === UNIQUE_VIOLATION) {
    throw new AssessmentError(429, 'An evaluation for this challenge is already running.')
  }
  if (attemptError || !attemptRow) throw attemptError ?? new Error('Attempt insert returned no row.')
  const attemptId = attemptRow.id as string

  let run
  try {
    run = await runPythonAgainstTests(code, getHiddenTests(challenge.id))
  } catch (error) {
    // Infrastructure failures do not count against the member.
    await markAttempt(admin, attemptId, { status: 'failed' })
    if (error instanceof SandboxUnavailableError) throw new AssessmentError(503, error.message)
    throw error
  }

  try {
    const result = await saveResult(admin, userId, assessment, startedAt, run.passedTests, run.totalTests)
    const badge = result.passed ? await issueVerification(admin, userId, assessment, result.id) : undefined
    await markAttempt(admin, attemptId, { status: 'submitted', submitted_at: nowIso(), result_id: result.id })

    const counts = { passed: 0, wrong_answer: 0, runtime_error: 0, time_limit: 0, output_limit: 0 }
    for (const o of run.outcomes) counts[o] += 1

    return {
      result: {
        id: result.id,
        score: result.score,
        passed: result.passed,
        passedTests: run.passedTests,
        totalTests: run.totalTests,
        passMark: assessment.pass_mark,
        completedAt: result.completedAt,
      },
      outcomes: counts,
      badge,
      badgeError: result.passed && !badge ? 'Your pass was saved, but the badge could not be issued. Please contact an admin.' : undefined,
    }
  } catch (error) {
    await markAttempt(admin, attemptId, { status: 'failed' })
    throw error
  }
}

// ---------------------------------------------------------------------------
// Verification record (badges and history) for the signed-in member.
// ---------------------------------------------------------------------------
export async function getVerificationRecord(userId: string): Promise<VerificationRecord> {
  const admin = createAdminClient()
  const [{ data: verifications, error: vError }, { data: results, error: rError }] = await Promise.all([
    admin
      .from('verifications')
      .select('id, skill_id, level, verified_at, assessment_result_id')
      .eq('user_id', userId)
      .eq('status', 'verified'),
    admin
      .from('assessment_results')
      .select('id, assessment_id, score, passed, correct_count, total_count, completed_at')
      .eq('user_id', userId)
      .order('completed_at', { ascending: false })
      .limit(100),
  ])
  if (vError || rError) throw vError ?? rError

  const assessmentIds = Array.from(new Set((results ?? []).map((r) => r.assessment_id as string)))
  const { data: assessments, error: aError } = assessmentIds.length
    ? await admin.from('assessments').select('id, skill_id, level, mode').in('id', assessmentIds)
    : { data: [], error: null }
  if (aError) throw aError
  const assessmentMap = new Map((assessments ?? []).map((a) => [a.id as string, a]))
  const scoreByResult = new Map((results ?? []).map((r) => [r.id as string, Number(r.score)]))

  return {
    badges: (verifications ?? []).map((v) => ({
      id: v.id as string,
      skillId: v.skill_id as SkillId,
      level: v.level as ProficiencyLevel,
      earnedAt: (v.verified_at as string) ?? '',
      score: scoreByResult.get(v.assessment_result_id as string) ?? null,
      badgeCode: badgeCode(v.skill_id, v.level, v.id),
    })),
    history: (results ?? []).flatMap((r) => {
      const a = assessmentMap.get(r.assessment_id as string)
      if (!a) return []
      return [
        {
          id: r.id as string,
          skillId: a.skill_id as SkillId,
          level: a.level as ProficiencyLevel,
          mode: a.mode as Mode,
          score: Number(r.score),
          passed: Boolean(r.passed),
          correctCount: Number(r.correct_count ?? 0),
          totalCount: Number(r.total_count ?? 0),
          completedAt: r.completed_at as string,
        },
      ]
    }),
  }
}
