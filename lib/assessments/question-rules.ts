/**
 * Quality rules for a multiple-choice question. Used by the admin editor (to
 * show problems before saving) and by the server (to refuse bad questions).
 * The seed script in scripts/question-bank applies the same rules.
 */
export interface QuestionDraft {
  topic: string
  prompt: string
  options: string[]
  correctOption: number
  explanation: string
}

export const QUESTION_LIMITS = {
  topic: 80,
  prompt: 1200,
  option: 300,
  explanation: 1200,
} as const

/** Lower-case, collapse whitespace and drop punctuation, for duplicate checks. */
export function normaliseText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** Returns a list of problems; an empty list means the draft can be saved. */
export function checkQuestion(draft: Partial<QuestionDraft>): string[] {
  const problems: string[] = []
  const topic = draft.topic?.trim() ?? ''
  const prompt = draft.prompt?.trim() ?? ''
  const explanation = draft.explanation?.trim() ?? ''
  const options = Array.isArray(draft.options) ? draft.options.map((o) => (typeof o === 'string' ? o.trim() : '')) : []

  if (!topic) problems.push('Add a topic.')
  else if (topic.length > QUESTION_LIMITS.topic) problems.push(`Keep the topic under ${QUESTION_LIMITS.topic} characters.`)

  if (prompt.length < 15) problems.push('Write a question of at least 15 characters.')
  else if (prompt.length > QUESTION_LIMITS.prompt) problems.push(`Keep the question under ${QUESTION_LIMITS.prompt} characters.`)

  if (options.length !== 4) problems.push('Give exactly four options.')
  if (options.some((o) => !o)) problems.push('Fill in every option.')
  if (options.some((o) => o.length > QUESTION_LIMITS.option)) problems.push(`Keep each option under ${QUESTION_LIMITS.option} characters.`)
  // Options keep punctuation and case ("-1" vs "1", "main" vs "Main" are different answers); only spacing is ignored.
  if (new Set(options.map((o) => o.replace(/\s+/g, ' '))).size !== options.length) {
    problems.push('Every option must be different.')
  }
  if (options.some((o) => /^(all|none|both) of the above\.?$/i.test(o))) {
    problems.push('Avoid "all/none/both of the above"; write four standalone options.')
  }

  if (!Number.isInteger(draft.correctOption) || (draft.correctOption as number) < 0 || (draft.correctOption as number) > 3) {
    problems.push('Mark exactly one correct option.')
  }

  if (explanation.length < 20) problems.push('Explain why the answer is correct (at least 20 characters).')
  else if (explanation.length > QUESTION_LIMITS.explanation) problems.push(`Keep the explanation under ${QUESTION_LIMITS.explanation} characters.`)

  return problems
}
