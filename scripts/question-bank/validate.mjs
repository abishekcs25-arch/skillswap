// Checks every file in supabase/seed/question-bank.
//
//   node scripts/question-bank/validate.mjs              all subjects, 20 per level
//   node scripts/question-bank/validate.mjs --partial    allow unfinished subjects
//   node scripts/question-bank/validate.mjs --balance    also spread answers evenly over A-D (rewrites files)
import { BANK_DIR, balancePositions, bankFiles, readBankFile, validateBank, writeBankFile } from './bank.mjs'
import { SKILLS } from '../../lib/data/skills.ts'

const args = new Set(process.argv.slice(2))
const allowPartial = args.has('--partial')
const files = bankFiles()
if (files.length === 0) {
  console.error(`No bank files in ${BANK_DIR}`)
  process.exit(1)
}

const seenKeys = new Map()
let errorCount = 0
let total = 0
for (const file of files) {
  const bank = readBankFile(file)
  if (args.has('--balance')) {
    const moved = balancePositions(bank)
    if (moved > 0) {
      writeBankFile(file, bank)
      console.log(`${file}: moved ${moved} answer(s) to balance positions`)
    }
  }
  const { errors, summary } = validateBank(file, bank, { allowPartial, seenKeys })
  for (const e of errors) console.error(`  x ${e}`)
  errorCount += errors.length
  if (summary) {
    const counts = Object.entries(summary.counts).map(([l, c]) => `${l} ${c} [${summary.positions[l].join('/')}]`)
    total += Object.values(summary.counts).reduce((a, b) => a + b, 0)
    console.log(`${errors.length ? 'FAIL' : 'ok  '} ${summary.skillId.padEnd(18)} ${counts.join('  ')}`)
  }
}

const missing = SKILLS.filter((s) => !files.includes(`${s.id}.json`)).map((s) => s.id)
if (missing.length && !allowPartial) {
  console.error(`  x missing subjects: ${missing.join(', ')}`)
  errorCount += missing.length
}
console.log(`\n${total} questions in ${files.length} subject(s); ${errorCount} problem(s).`)
if (missing.length) console.log(`Not written yet: ${missing.join(', ')}`)
process.exit(errorCount ? 1 : 0)
