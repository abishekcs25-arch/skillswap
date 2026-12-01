
'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  Code2,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react'

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { SkillIcon } from '@/components/shared/skill-icon'
import { PageHeader } from '@/components/shared/page-header'

import {
  PASS_MARK,
  type AssessmentMode,
} from '@/lib/data/assessments'
import {
  ASSESSMENT_QUESTION_BANK,
  type AssessmentDifficulty,
} from '@/lib/data/assessment-question-bank'
import { SKILLS } from '@/lib/data/skills'
import type { ProficiencyLevel, SkillId } from '@/lib/types'
import { cn } from '@/lib/utils'

type AssessmentStage = 'select' | 'mcq' | 'practical' | 'results'

type PracticalEvaluation = {
  passed: boolean
  score: number
  passedTests: number
  totalTests: number
  message: string
}

export function AssessmentWorkspace() {
  const [stage, setStage] = useState<AssessmentStage>('select')
  const [skillId, setSkillId] = useState<SkillId>('java')
  const [level, setLevel] = useState<ProficiencyLevel>('Intermediate')
  const [difficulty, setDifficulty] = useState<AssessmentDifficulty>('Easy')
  const [mode, setMode] = useState<AssessmentMode>('mcq')
  const [questionIndex, setQuestionIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const [secondsLeft, setSecondsLeft] = useState(300)
 const [code, setCode] = useState(
  'import json\n\nnumbers = json.loads(input())\n# Find and print the largest number\n'
)
  const [codeRun, setCodeRun] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [practicalEvaluation, setPracticalEvaluation] =
  useState<PracticalEvaluation | null>(null)

const [isEvaluating, setIsEvaluating] = useState(false)
const [evaluationError, setEvaluationError] = useState('')

  const skill = SKILLS.find((item) => item.id === skillId) ?? SKILLS[0]

  const questions = useMemo(
    () =>
      ASSESSMENT_QUESTION_BANK.filter(
        (item) =>
          item.skillId === skillId &&
          item.difficulty === difficulty
      ),
    [skillId, difficulty]
  )

  const question = questions[questionIndex]
  const totalQuestions = questions.length
  const answeredCount = Object.keys(answers).length

  const score = useMemo(() => {
    if (totalQuestions === 0) return 0

    const correct = questions.reduce(
      (total, item, index) =>
        total + (answers[index] === item.answer ? 1 : 0),
      0
    )

    return Math.round((correct / totalQuestions) * 100)
  }, [answers, questions, totalQuestions])

  useEffect(() => {
    if (stage !== 'mcq' || submitted) return

    const timer = window.setInterval(() => {
      setSecondsLeft((current) => Math.max(0, current - 1))
    }, 1000)

    return () => window.clearInterval(timer)
  }, [stage, submitted])

  useEffect(() => {
    if (stage === 'mcq' && secondsLeft === 0) {
      setSubmitted(true)
      setStage('results')
    }
  }, [secondsLeft, stage])

  
  const startAssessment = () => {
    setAnswers({})
    setQuestionIndex(0)
    setSecondsLeft(300)
    setSubmitted(false)
    setCodeRun(false)
    setPracticalEvaluation(null)
    setEvaluationError('')

    if (mode === 'mcq' && questions.length === 0) return

    setStage(mode === 'mcq' ? 'mcq' : 'practical')
  }

  const submitMcq = () => {
    setSubmitted(true)
    setStage('results')
  }

  const submitPractical = async () => {
    if (skillId !== 'python') {
      setEvaluationError(
        'Practical evaluation is currently available only for Python.'
      )
      return
    }

    setIsEvaluating(true)
    setEvaluationError('')
    setPracticalEvaluation(null)

    try {
      const response = await fetch('/api/assessments/run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          challengeId: 'python-largest',
          code,
        }),
      })

      const data = await response.json()
      console.log('PRACTICAL EVALUATION RESPONSE:', data)

      if (!response.ok) {
        throw new Error(data.error || 'Evaluation failed.')
      }

      setPracticalEvaluation(data)
      setSubmitted(true)
      setStage('results')
    } catch (error) {
      setEvaluationError(
        error instanceof Error
          ? error.message
          : 'Could not evaluate your code. Please try again.'
      )
    } finally {
      setIsEvaluating(false)
    }
  }

 

  if (stage === 'select') {
    return (
      <AssessmentSelection
        skillId={skillId}
        setSkillId={(newSkillId) => {
  setSkillId(newSkillId)
  setCode(
    newSkillId === 'python'
      ? 'import json\n\nnumbers = json.loads(input())\n# Find and print the largest number\n'
      : '// Practical evaluation is currently available only for Python.'
  )
}}
        level={level}
        setLevel={setLevel}
        difficulty={difficulty}
        setDifficulty={setDifficulty}
        mode={mode}
        setMode={setMode}
        onStart={startAssessment}
      />
    )
  }

  if (stage === 'practical') {
    return (
      <PracticalAssessment
        skill={skill}
        level={level}
        code={code}
        setCode={setCode}
        codeRun={codeRun}
        setCodeRun={setCodeRun}
        onSubmit={submitPractical}
        onBack={() => setStage('select')}
        isEvaluating={isEvaluating}
        evaluationError={evaluationError}
      />
    )
  }

  if (stage === 'results') {
    return (
      <AssessmentResults
        skill={skill}
        level={level}
        difficulty={difficulty}
        score={mode === 'practical' ? (practicalEvaluation?.score ?? 0) : score}
        mode={mode}
        practicalPassed={practicalEvaluation?.passed === true}
        answers={answers}
        questions={questions}
        onRetake={() => setStage('select')}
      />
    )
  }

  if (!question) {
    return (
      <Alert>
        <AlertCircle />
        <AlertTitle>No questions found</AlertTitle>
        <AlertDescription>
          No questions are available for this course and difficulty.
          Please return to the selection screen.
        </AlertDescription>
        <Button onClick={() => setStage('select')}>
          Back to selection
        </Button>
      </Alert>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`${skill.name} assessment`}
        description={`${level} proficiency · ${difficulty} difficulty · ${totalQuestions} questions`}
        actions={
          <Badge variant="secondary">
            <ShieldCheck data-icon="inline-start" />
            Verification assessment
          </Badge>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <Card>
          <CardHeader className="gap-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <SkillIcon skillId={skill.id} />
                <div>
                  <CardTitle className="text-base">
                    Question {questionIndex + 1} of {totalQuestions}
                  </CardTitle>
                  <CardDescription>{question.topic}</CardDescription>
                </div>
              </div>

              <Badge variant={secondsLeft < 60 ? 'destructive' : 'outline'}>
                <Clock3 data-icon="inline-start" />
                {Math.floor(secondsLeft / 60)}:
                {String(secondsLeft % 60).padStart(2, '0')}
              </Badge>
            </div>

            <Progress
              value={(answeredCount / totalQuestions) * 100}
              aria-label="Assessment progress"
            />
          </CardHeader>

          <CardContent className="flex flex-col gap-6">
            <h2 className="text-xl font-semibold leading-snug">
              {question.prompt}
            </h2>

            <div className="grid gap-3">
              {question.options.map((option, index) => {
                const selected = answers[questionIndex] === index

                return (
                  <button
                    key={`${question.id}-${index}`}
                    type="button"
                    onClick={() =>
                      setAnswers((current) => ({
                        ...current,
                        [questionIndex]: index,
                      }))
                    }
                    className={cn(
                      'flex items-center gap-3 rounded-lg border p-4 text-left text-sm transition-colors hover:bg-muted',
                      selected &&
                        'border-primary bg-primary/5 ring-2 ring-primary/20'
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium',
                        selected &&
                          'border-primary bg-primary text-primary-foreground'
                      )}
                    >
                      {String.fromCharCode(65 + index)}
                    </span>

                    <span>{option}</span>

                    {selected && (
                      <Check className="ml-auto size-4 text-primary" />
                    )}
                  </button>
                )
              })}
            </div>
          </CardContent>

          <CardFooter className="justify-between gap-3">
            <Button
              variant="ghost"
              onClick={() => setStage('select')}
            >
              <ArrowLeft data-icon="inline-start" />
              Exit assessment
            </Button>

            <div className="flex gap-2">
              {questionIndex > 0 && (
                <Button
                  variant="outline"
                  onClick={() =>
                    setQuestionIndex((current) => current - 1)
                  }
                >
                  Previous
                </Button>
              )}

              {questionIndex < totalQuestions - 1 ? (
                <Button
                  onClick={() =>
                    setQuestionIndex((current) => current + 1)
                  }
                >
                  Next
                  <ArrowRight data-icon="inline-end" />
                </Button>
              ) : (
                <Button
                  onClick={submitMcq}
                  disabled={answeredCount < totalQuestions}
                >
                  Submit assessment
                  <Send data-icon="inline-end" />
                </Button>
              )}
            </div>
          </CardFooter>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Assessment rules</CardTitle>
            <CardDescription>Before you submit</CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4 text-sm text-muted-foreground">
            <p className="flex gap-2">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
              Pass mark is {PASS_MARK}%.
            </p>

            <p className="flex gap-2">
              <Clock3 className="mt-0.5 size-4 shrink-0 text-primary" />
              You have 5 minutes to complete this attempt.
            </p>

            <p className="flex gap-2">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
              Passing unlocks teaching eligibility at this level.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function AssessmentSelection({
  skillId,
  setSkillId,
  level,
  setLevel,
  difficulty,
  setDifficulty,
  mode,
  setMode,
  onStart,
}: {
  skillId: SkillId
  setSkillId: (value: SkillId) => void
  level: ProficiencyLevel
  setLevel: (value: ProficiencyLevel) => void
  difficulty: AssessmentDifficulty
  setDifficulty: (value: AssessmentDifficulty) => void
  mode: AssessmentMode
  setMode: (value: AssessmentMode) => void
  onStart: () => void
}) {
  const questionCount = ASSESSMENT_QUESTION_BANK.filter(
    (item) =>
      item.skillId === skillId &&
      item.difficulty === difficulty
  ).length

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Skill assessment"
        description="Choose a course and assessment settings to begin."
      />

      <Card>
        <CardHeader>
          <CardTitle>Configure your assessment</CardTitle>
          <CardDescription>
            Select your course, proficiency level and question difficulty.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium" htmlFor="assessment-skill">
              Select course
            </label>

            <select
              id="assessment-skill"
              value={skillId}
              onChange={(event) => {
  const newSkillId = event.target.value as SkillId
  setSkillId(newSkillId)
}}
              className="h-11 rounded-lg border bg-background px-3 text-sm"
            >
              {SKILLS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>

          <Separator />

          <div className="flex flex-col gap-3">
            <span className="text-sm font-medium">
              Teaching proficiency level
            </span>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(
                ['Beginner', 'Intermediate', 'Advanced'] as ProficiencyLevel[]
              ).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setLevel(item)}
                  className={cn(
                    'rounded-lg border p-3 text-left text-sm transition-colors hover:bg-muted',
                    level === item &&
                      'border-primary bg-primary/5 ring-2 ring-primary/20'
                  )}
                >
                  <span className="block font-medium">{item}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {item === 'Beginner'
                      ? 'Core concepts'
                      : item === 'Intermediate'
                        ? 'Practical fluency'
                        : 'Deep expertise'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <Separator />

          <div className="flex flex-col gap-3">
            <span className="text-sm font-medium">
              Question difficulty
            </span>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(
                ['Easy', 'Moderate', 'Difficult'] as AssessmentDifficulty[]
              ).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setDifficulty(item)}
                  className={cn(
                    'rounded-lg border p-3 text-left text-sm transition-colors hover:bg-muted',
                    difficulty === item &&
                      'border-primary bg-primary/5 ring-2 ring-primary/20'
                  )}
                >
                  <span className="block font-medium">{item}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {item === 'Easy'
                      ? 'Fundamentals'
                      : item === 'Moderate'
                        ? 'Applied knowledge'
                        : 'Advanced concepts'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <Separator />

          <div className="flex flex-col gap-3">
            <span className="text-sm font-medium">
              Assessment type
            </span>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode('mcq')}
                className={cn(
                  'rounded-lg border p-4 text-left transition-colors hover:bg-muted',
                  mode === 'mcq' &&
                    'border-primary bg-primary/5 ring-2 ring-primary/20'
                )}
              >
                <span className="block font-medium">
                  Knowledge assessment
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  Multiple-choice questions
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMode('practical')}
                className={cn(
                  'rounded-lg border p-4 text-left transition-colors hover:bg-muted',
                  mode === 'practical' &&
                    'border-primary bg-primary/5 ring-2 ring-primary/20'
                )}
              >
                <span className="block font-medium">
                  Practical challenge
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  Coding challenge simulation
                </span>
              </button>
            </div>
          </div>

          <div className="rounded-lg bg-muted p-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium">Available questions</span>
              <Badge variant="secondary">
                {questionCount} questions
              </Badge>
            </div>

            <p className="mt-2 text-muted-foreground">
              Your selected course and difficulty determine the questions.
              Each combination contains five questions.
            </p>
          </div>
        </CardContent>

        <CardFooter>
          <Button
            className="w-full"
            onClick={onStart}
            disabled={mode === 'mcq' && questionCount === 0}
          >
            Start assessment
            <ArrowRight data-icon="inline-end" />
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}


function PracticalAssessment({
  skill,
  level,
  code,
  setCode,
  codeRun,
  setCodeRun,
  onSubmit,
  onBack,
  isEvaluating,
  evaluationError,
}: {
  skill: typeof SKILLS[number]
  level: ProficiencyLevel
  code: string
  setCode: (value: string) => void
  codeRun: boolean
  setCodeRun: (value: boolean) => void
  onSubmit: () => void | Promise<void>
  onBack: () => void
  isEvaluating: boolean
  evaluationError: string
}) {
  const challenges: Record<
    string,
    {
      title: string
      description: string
      language: string
      sampleInput: string
      sampleOutput: string
    }
  > = {
    java: {
      title: 'Reverse a string',
      description:
        'Write a Java program that accepts a string and returns the string in reverse order.',
      language: 'Java',
      sampleInput: 'hello',
      sampleOutput: 'olleh',
    },
    python: {
      title: 'Find the largest number',
      description:
        'Read a JSON list of numbers from standard input and print the largest number.',
      language: 'Python',
      sampleInput: '[12, 45, 7, 89, 23]',
      sampleOutput: '89',
    },
    cpp: {
      title: 'Calculate the array sum',
      description:
        'Write a C++ program that calculates the sum of all elements in an integer array.',
      language: 'C++',
      sampleInput: '[10, 20, 30, 40]',
      sampleOutput: '100',
    },
    go: {
      title: 'Count word frequency',
      description:
        'Write a Go program that counts how many times each word appears in a given sentence.',
      language: 'Go',
      sampleInput: 'go java go python go',
      sampleOutput: 'go: 3, java: 1, python: 1',
    },
    rust: {
      title: 'Filter even numbers',
      description:
        'Write a Rust program that takes a vector of integers and returns only the even numbers.',
      language: 'Rust',
      sampleInput: '[1, 2, 3, 4, 5, 6]',
      sampleOutput: '[2, 4, 6]',
    },
    dsa: {
      title: 'Validate parentheses',
      description:
        'Use a stack to determine whether the parentheses in a given expression are balanced.',
      language: 'Algorithm',
      sampleInput: '({[]})',
      sampleOutput: 'true',
    },
    react: {
      title: 'Create a greeting component',
      description:
        'Create a React component that accepts a name as a prop and displays a personalized greeting.',
      language: 'React / JSX',
      sampleInput: 'name = "Alex"',
      sampleOutput: 'Hello, Alex!',
    },
    express: {
      title: 'Create a status API',
      description:
        'Create an Express GET route at /api/status that returns a JSON response containing status: "success".',
      language: 'JavaScript / Express',
      sampleInput: 'GET /api/status',
      sampleOutput: '{"status":"success"}',
    },
    'html-css': {
      title: 'Design a profile card',
      description:
        'Create an HTML profile card with a heading, short description and button. Use CSS to add spacing, borders and a responsive layout.',
      language: 'HTML / CSS',
      sampleInput: 'Profile: Alex',
      sampleOutput: 'A responsive profile card with a heading, description and button.',
    },
  }

  const challenge = challenges[skill.id] ?? {
    title: `${skill.name} practical task`,
    description: `Create a small practical solution that demonstrates your understanding of ${skill.name}. Explain the steps and expected result.`,
    language: 'Course-specific solution',
    sampleInput: 'Describe your input or task',
    sampleOutput: 'Describe the expected result',
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`${skill.name} practical challenge`}
        description={`${level} level · course-specific challenge`}
        actions={
          <Badge variant="outline">
            <Code2 data-icon="inline-start" />
            {challenge.language}
          </Badge>
        }
      />

            <Alert>
        <ShieldCheck />
        <AlertTitle>
          {skill.id === 'python'
            ? 'Real Python code evaluation enabled'
            : 'Practical evaluation not yet available'}
        </AlertTitle>
        <AlertDescription>
          {skill.id === 'python'
            ? 'Your Python solution is executed in an isolated server-side sandbox and checked against five test cases.'
            : 'Currently, practical code evaluation is available only for Python.'}
        </AlertDescription>
      </Alert>

      {evaluationError && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertTitle>Evaluation failed</AlertTitle>
          <AlertDescription>{evaluationError}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <CardHeader>
            <CardTitle>{challenge.title}</CardTitle>
            <CardDescription>
              {challenge.description}
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center justify-between rounded-md bg-muted p-3 text-xs">
              <span>Course</span>
              <span className="font-medium">{skill.name}</span>
            </div>

            <div>
              <p className="mb-2 text-sm font-medium">Your solution</p>
              <textarea
                aria-label="Code editor"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value)
                  setCodeRun(false)
                }}
                spellCheck={false}
                placeholder="Write your solution here..."
                className="min-h-72 w-full resize-y rounded-lg border bg-slate-950 p-4 font-mono text-sm leading-relaxed text-slate-100 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            {codeRun && (
              <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm">
                <p className="font-medium">Reference sample output</p>
                <code className="mt-2 block whitespace-pre-wrap text-xs">
                  {challenge.sampleOutput}
                </code>
                <p className="mt-2 text-xs text-muted-foreground">
                  This is an example output, not the result of running your code.
                </p>
              </div>
            )}
          </CardContent>

          <CardFooter className="justify-between">
            <Button variant="ghost" onClick={onBack}>
              <ArrowLeft data-icon="inline-start" />
              Back
            </Button>

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setCodeRun(true)}
              >
                <Play data-icon="inline-start" />
                Show sample
              </Button>

              <Button onClick={onSubmit} disabled={isEvaluating}>
  {isEvaluating ? 'Evaluating...' : 'Submit challenge'}
  <Send data-icon="inline-end" />
</Button>
            </div>
          </CardFooter>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Problem details</CardTitle>
            <CardDescription>
              Example input and expected output
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4 text-sm">
            <div>
              <p className="font-medium">Sample input</p>
              <code className="mt-1 block whitespace-pre-wrap rounded bg-muted p-3 text-xs">
                {challenge.sampleInput}
              </code>
            </div>

            <div>
              <p className="font-medium">Expected output</p>
              <code className="mt-1 block whitespace-pre-wrap rounded bg-muted p-3 text-xs">
                {challenge.sampleOutput}
              </code>
            </div>

            <Separator />

            <p className="text-xs text-muted-foreground">
              Actual code evaluation, test cases and automatic scoring
              are not connected yet.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}


function AssessmentResults({
  skill,
  level,
  difficulty,
  score,
  mode,
  practicalPassed,
  answers,
  questions,
  onRetake,
}: {
  skill: typeof SKILLS[number]
  level: ProficiencyLevel
  difficulty: AssessmentDifficulty
  score: number
  mode: AssessmentMode
  practicalPassed: boolean
  answers: Record<number, number>
  questions: typeof ASSESSMENT_QUESTION_BANK
  onRetake: () => void
}) {
  const passed =
  mode === 'mcq'
    ? score >= PASS_MARK
    : practicalPassed && score >= PASS_MARK

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader
        title="Assessment results"
        description={`${skill.name} · ${level} · ${difficulty} · ${
          mode === 'mcq' ? 'Knowledge check' : 'Practical challenge'
        }`}
        actions={
          <Button variant="outline" onClick={onRetake}>
            <RotateCcw data-icon="inline-start" />
            Retake assessment
          </Button>
        }
      />

      <Card
        className={cn(
          'border-2',
          passed ? 'border-success/30' : 'border-warning/40'
        )}
      >
        <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
          <span
            className={cn(
              'flex size-14 items-center justify-center rounded-full',
              passed
                ? 'bg-success/15 text-success'
                : 'bg-warning/15 text-warning-foreground'
            )}
          >
            {passed ? (
              <CheckCircle2 className="size-7" />
            ) : (
              <XCircle className="size-7" />
            )}
          </span>

          <div>
            <h2 className="text-2xl font-semibold">
              {passed ? 'Teaching eligibility unlocked' : 'Not quite there yet'}
            </h2>

            <p className="mt-1 text-muted-foreground">
              {passed
                ? `You passed the ${level} ${skill.name} assessment.`
                : `You need ${PASS_MARK}% to verify this teaching level.`}
            </p>
          </div>

          <div className="text-5xl font-semibold tracking-tight">
            {score}%
          </div>

          <Badge variant={passed ? 'default' : 'secondary'}>
            {passed ? 'Passed' : 'Needs a retake'}
          </Badge>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Topic-wise performance
            </CardTitle>
            <CardDescription>
              Review what to revisit before your next attempt.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            {mode === 'mcq' ? (
              questions.map((item, index) => {
                const correct = answers[index] === item.answer

                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={cn(
                          'flex size-5 items-center justify-center rounded-full',
                          correct
                            ? 'bg-success/15 text-success'
                            : 'bg-destructive/10 text-destructive'
                        )}
                      >
                        {correct ? (
                          <Check className="size-3" />
                        ) : (
                          <XCircle className="size-3" />
                        )}
                      </span>
                      {item.topic}
                    </span>

                    <span className="text-xs text-muted-foreground">
                      {correct ? 'Strong' : 'Review'}
                    </span>
                  </div>
                )
              })
            ) : (
              <p className="text-sm text-muted-foreground">
                Python practical assessments are evaluated using real code execution against hidden test cases. Evaluation for other programming languages is coming soon.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              What happens next?
            </CardTitle>
          </CardHeader>

          <CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
            <p>
              Verified levels appear on your public profile and teacher cards.
            </p>

            <p>
              Your teaching reputation is separate and grows through learner
              ratings after completed exchanges.
            </p>

            <Button
              render={<a href="/verification" />}
              nativeButton={false}
            >
              View verification record
              <ArrowRight data-icon="inline-end" />
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
