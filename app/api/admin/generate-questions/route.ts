import { randomInt } from 'node:crypto'
import { NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod'
import { requireAdmin } from '@/lib/supabase/require-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSkill } from '@/lib/data/skills'
import { LEVEL_DIFFICULTY, isProficiencyLevel } from '@/lib/assessments/config'
import { checkQuestion, type QuestionDraft } from '@/lib/assessments/question-rules'
import { isSkillId } from '@/lib/assessments/server/service'
import { readJson } from '@/lib/assessments/server/http'

export const runtime = 'nodejs'
export const maxDuration = 120

const DraftSchema = z.object({
  questions: z.array(
    z.object({
      topic: z.string(),
      prompt: z.string(),
      options: z.array(z.string()),
      correctOption: z.number().int(),
      explanation: z.string(),
    })
  ),
})

const LEVEL_GUIDE = {
  Beginner: 'Easy: core definitions, syntax and direct application of a single concept.',
  Intermediate: 'Moderate: applying concepts to short scenarios, reading small code snippets, comparing approaches.',
  Advanced: 'Difficult: multi-step reasoning, edge cases, trade-offs, performance and debugging realistic situations.',
} as const

const SYSTEM_PROMPT = `You write multiple-choice questions for a university skill-verification assessment.
Every question must be technically correct, unambiguous and answerable without outside context.
Rules for each question:
- Exactly four options; exactly one is correct; the other three are plausible to a learner but clearly wrong to an expert.
- Never use "all of the above", "none of the above" or "both".
- Test understanding, application or problem-solving, not trivia. Vary the topics.
- When a question includes code, make it short, valid and self-contained, and compute the answer carefully.
- The explanation says why the correct option is right and, briefly, why the most tempting wrong option is wrong.
- Do not repeat or lightly reword any question in the "already in the bank" list.
- correctOption is the 0-based index of the correct option.`

/** Moves the correct answer to a uniformly random position. */
function shuffleOptions(q: QuestionDraft): QuestionDraft {
  const order = [0, 1, 2, 3]
  for (let i = order.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return { ...q, options: order.map((i) => q.options[i]), correctOption: order.indexOf(q.correctOption) }
}

/** Drafts questions with Claude for an admin to review. Nothing is saved here. */
export async function POST(request: Request) {
  const guard = await requireAdmin()
  if (!guard.ok) return guard.response
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: 'Drafting is not configured: ANTHROPIC_API_KEY is not set.' }, { status: 503 })
  }

  const body = await readJson(request)
  const count = Number(body?.count)
  const focus = typeof body?.focus === 'string' ? body.focus.trim().slice(0, 500) : ''
  if (!body || !isSkillId(body.skillId) || !isProficiencyLevel(body.level)) {
    return NextResponse.json({ error: 'Choose a valid skill and level.' }, { status: 400 })
  }
  if (!Number.isInteger(count) || count < 1 || count > 10) {
    return NextResponse.json({ error: 'Ask for between 1 and 10 drafts.' }, { status: 400 })
  }
  const skill = getSkill(body.skillId)
  const level = body.level

  // Show Claude what is already in the bank so it avoids duplicates.
  const admin = createAdminClient()
  const { data: assessment } = await admin
    .from('assessments')
    .select('id')
    .eq('skill_id', skill.id)
    .eq('level', level)
    .eq('mode', 'mcq')
    .maybeSingle()
  const { data: existing } = assessment
    ? await admin.from('questions').select('prompt').eq('assessment_id', assessment.id).neq('status', 'rejected').limit(200)
    : { data: [] }
  const existingList = (existing ?? []).map((q, i) => `${i + 1}. ${q.prompt}`).join('\n') || '(none yet)'

  const userPrompt = `Skill: ${skill.name} (${skill.description})
Typical topics: ${skill.topics.join(', ')}
Level: ${level}. ${LEVEL_GUIDE[level]}
Write ${count} new question${count === 1 ? '' : 's'} at exactly this difficulty (${LEVEL_DIFFICULTY[level]}).
${focus ? `Admin focus: ${focus}\n` : ''}
Already in the bank (do not duplicate):
${existingList}`

  const client = new Anthropic()
  try {
    const response = await client.beta.messages.parse({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'high', format: betaZodOutputFormat(DraftSchema) },
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userPrompt }],
    })

    if (response.stop_reason === 'refusal') {
      return NextResponse.json({ error: 'Claude declined this request. Try a different focus.' }, { status: 502 })
    }
    const parsed = response.parsed_output
    if (!parsed) {
      return NextResponse.json({ error: 'Claude returned an unexpected format. Please try again.' }, { status: 502 })
    }

    // Keep only drafts that pass the same rules the server enforces on save.
    const valid = parsed.questions
      .map((q) => ({ ...q, options: q.options.slice(0, 4) }))
      .filter((q) => q.options.length === 4 && checkQuestion(q).length === 0)
      .map(shuffleOptions)

    return NextResponse.json({
      questions: valid,
      discarded: parsed.questions.length - valid.length,
    })
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      return NextResponse.json({ error: 'The Anthropic API key was rejected.' }, { status: 503 })
    }
    if (error instanceof Anthropic.RateLimitError) {
      return NextResponse.json({ error: 'Too many drafting requests. Please wait a minute.' }, { status: 429 })
    }
    if (error instanceof Anthropic.APIError) {
      console.error('Claude API error:', error.status, error.message)
      return NextResponse.json({ error: 'Claude is unavailable right now. Please try again.' }, { status: 502 })
    }
    console.error('Question drafting failed:', error)
    return NextResponse.json({ error: 'Drafting failed. Please try again.' }, { status: 500 })
  }
}
