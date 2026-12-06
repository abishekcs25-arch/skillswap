// Loads and checks the curated question bank in supabase/seed/question-bank.
// Imports the same rule set the server uses (Node runs the .ts files directly).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkQuestion, normaliseText } from '../../lib/assessments/question-rules.ts'
import { SKILLS } from '../../lib/data/skills.ts'
import { BANK_QUESTIONS_PER_LEVEL, LEVELS } from '../../lib/assessments/config.ts'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
export const BANK_DIR = path.join(ROOT, 'supabase', 'seed', 'question-bank')
export const LEVEL_LETTER = { Beginner: 'b', Intermediate: 'i', Advanced: 'a' }
const SKILL_IDS = new Set(SKILLS.map((s) => s.id))

export function bankFiles() {
  if (!fs.existsSync(BANK_DIR)) return []
  return fs.readdirSync(BANK_DIR).filter((f) => f.endsWith('.json')).sort()
}

export function readBankFile(file) {
  return JSON.parse(fs.readFileSync(path.join(BANK_DIR, file), 'utf8'))
}

export function writeBankFile(file, bank) {
  fs.writeFileSync(path.join(BANK_DIR, file), JSON.stringify(bank, null, 2) + '\n')
}

/** Deterministic PRNG (FNV-1a seed + mulberry32) so every run makes the same choices. */
function seededRandom(text) {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0
  return () => {
    h = (h + 0x6d2b79f5) >>> 0
    let t = h
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Target answer positions for a level: each of A-D used equally, in a fixed shuffled order. */
function targetPositions(seed, n) {
  const targets = Array.from({ length: n }, (_, i) => i % 4)
  const rand = seededRandom(seed)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[targets[i], targets[j]] = [targets[j], targets[i]]
  }
  return targets
}

/**
 * Spreads correct answers evenly over A-D by swapping the correct option into a
 * target slot. Only the order changes, never the content, so answer keys stay right.
 * Idempotent: a balanced file is left as it is.
 */
export function balancePositions(bank) {
  let moved = 0
  for (const level of LEVELS) {
    const questions = bank.levels?.[level] ?? []
    const targets = targetPositions(`${bank.skillId}:${level}`, questions.length)
    questions.forEach((q, i) => {
      const to = targets[i]
      if (q.correctOption === to) return
      ;[q.options[q.correctOption], q.options[to]] = [q.options[to], q.options[q.correctOption]]
      q.correctOption = to
      moved++
    })
  }
  return moved
}

/** Returns { errors, summary } for one bank file. */
export function validateBank(file, bank, { allowPartial = false, seenKeys = new Map() } = {}) {
  const errors = []
  const where = (q, level, i) => `${file} ${level}[${i}]${q?.key ? ` (${q.key})` : ''}`
  if (!bank || typeof bank !== 'object') return { errors: [`${file}: not a JSON object`], summary: null }
  if (!SKILL_IDS.has(bank.skillId)) errors.push(`${file}: unknown skillId "${bank.skillId}"`)
  if (file !== `${bank.skillId}.json`) errors.push(`${file}: file name must be ${bank.skillId}.json`)

  const prompts = new Map()
  const summary = { skillId: bank.skillId, counts: {}, positions: {} }
  for (const level of LEVELS) {
    const questions = bank.levels?.[level]
    if (!Array.isArray(questions)) {
      if (!allowPartial) errors.push(`${file}: missing level ${level}`)
      continue
    }
    summary.counts[level] = questions.length
    if (questions.length !== BANK_QUESTIONS_PER_LEVEL && !allowPartial) {
      errors.push(`${file} ${level}: has ${questions.length} questions, needs ${BANK_QUESTIONS_PER_LEVEL}`)
    }

    const positions = [0, 0, 0, 0]
    questions.forEach((q, i) => {
      const at = where(q, level, i)
      const keyPattern = new RegExp(`^${bank.skillId}-${LEVEL_LETTER[level]}-\\d{2}$`)
      if (typeof q.key !== 'string' || !keyPattern.test(q.key)) {
        errors.push(`${at}: key must look like ${bank.skillId}-${LEVEL_LETTER[level]}-01`)
      } else if (seenKeys.has(q.key)) {
        errors.push(`${at}: key also used at ${seenKeys.get(q.key)}`)
      } else {
        seenKeys.set(q.key, at)
      }
      for (const problem of checkQuestion(q)) errors.push(`${at}: ${problem}`)
      const extra = Object.keys(q).filter((k) => !['key', 'topic', 'prompt', 'options', 'correctOption', 'explanation'].includes(k))
      if (extra.length) errors.push(`${at}: unexpected field(s) ${extra.join(', ')}`)
      if (typeof q.prompt === 'string') {
        const norm = normaliseText(q.prompt)
        if (prompts.has(norm)) errors.push(`${at}: same question as ${prompts.get(norm)}`)
        else prompts.set(norm, at)
      }
      if (Number.isInteger(q.correctOption) && q.correctOption >= 0 && q.correctOption < 4) positions[q.correctOption]++
    })
    summary.positions[level] = positions

    // Answer keys must not cluster on one letter (guessing "B" should not pass).
    const n = questions.length
    if (n >= 8) {
      const lo = Math.floor(n / 4) - 2
      const hi = Math.ceil(n / 4) + 2
      if (positions.some((c) => c < lo || c > hi)) {
        errors.push(`${file} ${level}: answers by position A-D are ${positions.join('/')}; run "validate.mjs --balance"`)
      }
    }
  }
  return { errors, summary }
}
