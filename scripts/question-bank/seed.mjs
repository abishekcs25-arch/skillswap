// Loads the curated question bank into Supabase. Safe to run again: questions
// are matched by bank_key, so a second run only applies what changed.
//
// Needs supabase/migrations/20261206_assessment_integrity.sql to have been run,
// and NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SECRET_KEY in .env.local.
//
//   node scripts/question-bank/seed.mjs            dry run: report what would change
//   node scripts/question-bank/seed.mjs --apply    write the changes
//
// What it does, per subject file and level:
//   - creates or updates the published knowledge check (title, time, pass mark)
//   - inserts new questions with their answer keys; updates edited ones
//   - retires bank questions that were removed from the file
//   - retires older questions without a bank_key that fail the quality rules
//     (for example the first 10 Java questions, which have no explanations)
// It also publishes one practical assessment per Python challenge.
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { ROOT, bankFiles, readBankFile, validateBank } from './bank.mjs'
import { checkQuestion, normaliseText } from '../../lib/assessments/question-rules.ts'
import { SKILLS } from '../../lib/data/skills.ts'
import {
  LEVELS,
  LEVEL_DIFFICULTY,
  MCQ_DURATION_MINUTES,
  MCQ_PASS_MARK,
  PRACTICAL_DURATION_MINUTES,
  PRACTICAL_PASS_MARK,
} from '../../lib/assessments/config.ts'
import { PRACTICAL_CHALLENGES } from '../../lib/assessments/practical-challenges.ts'

const apply = process.argv.includes('--apply')
const log = (msg) => console.log(msg)

// 1. Every bank file must be complete and valid before anything is written.
const files = bankFiles()
const seenKeys = new Map()
let invalid = 0
for (const file of files) {
  const { errors } = validateBank(file, readBankFile(file), { seenKeys })
  for (const e of errors) console.error(`  x ${e}`)
  invalid += errors.length
}
if (invalid) {
  console.error(`\nThe bank has ${invalid} problem(s). Fix them (see validate.mjs) before seeding.`)
  process.exit(1)
}

// 2. Connect with the server key. The key is read from .env.local and never printed.
try {
  process.loadEnvFile(path.join(ROOT, '.env.local'))
} catch {
  console.error('Could not read .env.local.')
  process.exit(1)
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
if (!url || !key) {
  console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env.local.')
  process.exit(1)
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

// 3. Check the migration has been run.
{
  const { error: columnError } = await db.from('questions').select('bank_key').limit(1)
  const { error: tableError } = await db.from('assessment_attempts').select('id').limit(1)
  if (columnError || tableError) {
    console.error('The database is missing questions.bank_key or assessment_attempts.')
    console.error('Run supabase/migrations/20261206_assessment_integrity.sql in the Supabase SQL editor first.')
    process.exit(1)
  }
}

const stats = { assessments: 0, inserted: 0, updated: 0, adopted: 0, unchanged: 0, retired: 0, legacyRetired: 0 }

async function must(promise, what) {
  const { data, error } = await promise
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}

async function upsertAssessment(row) {
  stats.assessments++
  if (!apply) {
    const existing = await must(
      db.from('assessments').select('id').eq('skill_id', row.skill_id).eq('level', row.level).eq('mode', row.mode).maybeSingle(),
      'read assessment'
    )
    return existing?.id ?? null
  }
  const saved = await must(
    db.from('assessments').upsert(row, { onConflict: 'skill_id,level,mode' }).select('id').single(),
    `save assessment ${row.skill_id} ${row.level} ${row.mode}`
  )
  return saved.id
}

function sameQuestion(row, q, correct) {
  return (
    row.topic === q.topic &&
    row.prompt === q.prompt &&
    row.explanation === q.explanation &&
    JSON.stringify(row.options) === JSON.stringify(q.options) &&
    row.status === 'approved' &&
    correct === q.correctOption
  )
}

async function seedLevel(skill, level, questions) {
  const assessmentId = await upsertAssessment({
    skill_id: skill.id,
    level,
    mode: 'mcq',
    title: `${skill.name} ${level} Knowledge Check (${LEVEL_DIFFICULTY[level]})`,
    duration_minutes: MCQ_DURATION_MINUTES[level],
    pass_mark: MCQ_PASS_MARK,
    status: 'published',
  })

  const existing = assessmentId
    ? await must(
        db.from('questions').select('id, bank_key, topic, prompt, options, explanation, status').eq('assessment_id', assessmentId).range(0, 999),
        'read questions'
      )
    : []
  const keys = existing.length
    ? await must(db.from('answer_keys').select('question_id, correct_option').in('question_id', existing.map((r) => r.id)), 'read answer keys')
    : []
  const correctById = new Map(keys.map((k) => [k.question_id, k.correct_option]))
  const byKey = new Map(existing.filter((r) => r.bank_key).map((r) => [r.bank_key, r]))
  const unkeyedByPrompt = new Map(existing.filter((r) => !r.bank_key).map((r) => [normaliseText(r.prompt), r]))

  for (const q of questions) {
    const fields = { topic: q.topic, prompt: q.prompt, options: q.options, explanation: q.explanation, status: 'approved' }
    // An older question with the same wording is adopted rather than duplicated.
    const adopt = !byKey.has(q.key) ? unkeyedByPrompt.get(normaliseText(q.prompt)) : undefined
    const row = byKey.get(q.key) ?? adopt
    if (adopt) unkeyedByPrompt.delete(normaliseText(q.prompt))

    if (row && !adopt && sameQuestion(row, q, correctById.get(row.id))) {
      stats.unchanged++
      continue
    }
    if (row) {
      adopt ? stats.adopted++ : stats.updated++
      if (!apply) continue
      await must(db.from('questions').update({ ...fields, bank_key: q.key }).eq('id', row.id), `update ${q.key}`)
      await must(
        db.from('answer_keys').upsert({ question_id: row.id, correct_option: q.correctOption }, { onConflict: 'question_id' }),
        `save answer key ${q.key}`
      )
      continue
    }

    stats.inserted++
    if (!apply) continue
    const created = await must(
      db.from('questions').insert({ ...fields, assessment_id: assessmentId, bank_key: q.key, source: 'admin' }).select('id').single(),
      `insert ${q.key}`
    )
    const { error: keyError } = await db.from('answer_keys').insert({ question_id: created.id, correct_option: q.correctOption })
    if (keyError) {
      // Never leave a live question without an answer key.
      await db.from('questions').delete().eq('id', created.id)
      throw new Error(`answer key for ${q.key}: ${keyError.message}`)
    }
  }

  // Bank questions removed from the file are retired, not deleted, so past results keep their history.
  const fileKeys = new Set(questions.map((q) => q.key))
  for (const row of existing) {
    if (row.bank_key && !fileKeys.has(row.bank_key) && row.status === 'approved') {
      stats.retired++
      if (apply) await must(db.from('questions').update({ status: 'retired' }).eq('id', row.id), `retire ${row.bank_key}`)
    }
  }
  // Older unkeyed questions that fail the quality rules are retired too.
  for (const row of unkeyedByPrompt.values()) {
    if (row.status !== 'approved') continue
    const draft = { ...row, correctOption: correctById.get(row.id) }
    if (checkQuestion(draft).length > 0) {
      stats.legacyRetired++
      if (apply) await must(db.from('questions').update({ status: 'retired' }).eq('id', row.id), 'retire legacy question')
    }
  }
}

try {
  for (const file of files) {
    const bank = readBankFile(file)
    const skill = SKILLS.find((s) => s.id === bank.skillId)
    for (const level of LEVELS) await seedLevel(skill, level, bank.levels[level])
    log(`${apply ? 'seeded' : 'checked'} ${skill.id}`)
  }
  for (const c of PRACTICAL_CHALLENGES) {
    await upsertAssessment({
      skill_id: c.skillId,
      level: c.level,
      mode: 'practical',
      title: `${c.title} (${c.language} practical)`,
      duration_minutes: PRACTICAL_DURATION_MINUTES[c.level],
      pass_mark: PRACTICAL_PASS_MARK,
      status: 'published',
    })
  }
} catch (error) {
  console.error(`\nStopped: ${error.message}`)
  console.error('Nothing is lost: run the script again after fixing the cause; finished rows are matched by bank_key.')
  process.exit(1)
}

const missing = SKILLS.filter((s) => !files.includes(`${s.id}.json`)).map((s) => s.id)
log(`\n${apply ? 'Applied' : 'Dry run (nothing written)'}:`)
log(`  assessments created or updated: ${stats.assessments} (includes ${PRACTICAL_CHALLENGES.length} practical)`)
log(`  questions inserted: ${stats.inserted}, updated: ${stats.updated}, adopted: ${stats.adopted}, unchanged: ${stats.unchanged}`)
log(`  bank questions retired: ${stats.retired}, older invalid questions retired: ${stats.legacyRetired}`)
if (missing.length) log(`  subjects not in the bank yet: ${missing.join(', ')}`)
if (!apply) log('\nRun again with --apply to write these changes.')
