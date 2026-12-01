const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const filePath = path.join(
  __dirname,
  'lib',
  'data',
  'assessment-question-bank.ts'
)

const source = fs.readFileSync(filePath, 'utf8')
const sourceFile = ts.createSourceFile(
  filePath,
  source,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TS
)

const errors = []

if (sourceFile.parseDiagnostics.length > 0) {
  console.error('TypeScript syntax errors found:')
  sourceFile.parseDiagnostics.forEach(error => {
    console.error(ts.flattenDiagnosticMessageText(error.messageText, '\n'))
  })
  process.exit(1)
}

let bank = null

function findBank(node) {
  if (
    ts.isVariableDeclaration(node) &&
    node.name.getText(sourceFile) === 'ASSESSMENT_QUESTION_BANK'
  ) {
    bank = node.initializer
  }

  ts.forEachChild(node, findBank)
}

findBank(sourceFile)

if (!bank || !ts.isArrayLiteralExpression(bank)) {
  console.error('Could not find ASSESSMENT_QUESTION_BANK.')
  process.exit(1)
}

const expectedSkills = [
  'java', 'python', 'cpp', 'go', 'rust', 'dsa', 'dbms',
  'operating-systems', 'compiler-design', 'ml', 'data-analysis',
  'deep-learning', 'react', 'express', 'html-css',
  'cloud-computing', 'devops', 'cybersecurity',
  'embedded-systems', 'ar-vr', 'iot'
]

const difficulties = ['Easy', 'Moderate', 'Difficult']
const counts = {}
const ids = new Set()

function getProperty(object, name) {
  if (!ts.isObjectLiteralExpression(object)) return undefined

  const property = object.properties.find(
    item =>
      ts.isPropertyAssignment(item) &&
      item.name.getText(sourceFile).replace(/['"]/g, '') === name
  )

  return property?.initializer
}

function getString(node) {
  return node && (
    ts.isStringLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node)
  ) ? node.text : undefined
}

function getNumber(node) {
  return node && ts.isNumericLiteral(node)
    ? Number(node.text)
    : undefined
}

for (const item of bank.elements) {
  const id = getString(getProperty(item, 'id'))
  const skillId = getString(getProperty(item, 'skillId'))
  const difficulty = getString(getProperty(item, 'difficulty'))
  const topic = getString(getProperty(item, 'topic'))
  const prompt = getString(getProperty(item, 'prompt'))
  const explanation = getString(getProperty(item, 'explanation'))
  const options = getProperty(item, 'options')
  const answer = getNumber(getProperty(item, 'answer'))

  if (!id || !skillId || !difficulty || !topic || !prompt || !explanation) {
    errors.push(`Question ${id || '(unknown)'} has a missing or invalid field.`)
    continue
  }

  if (ids.has(id)) errors.push(`Duplicate question ID: ${id}`)
  ids.add(id)

  if (!expectedSkills.includes(skillId)) {
    errors.push(`${id}: unknown course "${skillId}"`)
    continue
  }

  if (!difficulties.includes(difficulty)) {
    errors.push(`${id}: invalid difficulty "${difficulty}"`)
    continue
  }

  if (!options || !ts.isArrayLiteralExpression(options) || options.elements.length !== 4) {
    errors.push(`${id}: expected exactly 4 options.`)
  }

  if (answer === undefined || answer < 0 || answer > 3) {
    errors.push(`${id}: answer must be a number from 0 to 3.`)
  }

  const key = `${skillId}-${difficulty}`
  counts[key] = (counts[key] || 0) + 1
}

for (const skill of expectedSkills) {
  for (const difficulty of difficulties) {
    const key = `${skill}-${difficulty}`
    if (counts[key] !== 5) {
      errors.push(`${key}: expected 5 questions, found ${counts[key] || 0}.`)
    }
  }
}

console.log('\nASSESSMENT QUESTION BANK VALIDATION')
console.log('-----------------------------------')
console.log(`Total questions: ${bank.elements.length}`)
console.log(`Unique question IDs: ${ids.size}`)
console.log(`Courses found: ${new Set(
  bank.elements.map(item => getString(getProperty(item, 'skillId')))
).size}`)

if (errors.length > 0) {
  console.log('\nVALIDATION FAILED:')
  errors.forEach(error => console.log('- ' + error))
  process.exit(1)
}

console.log('\nSUCCESS! All 21 courses have 5 questions per difficulty.')
console.log('315 questions checked. No validation errors found.')