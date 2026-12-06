'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  BadgeCheck,
  Check,
  CheckCircle2,
  Clock3,
  Code2,
  Lightbulb,
  Lock,
  RotateCcw,
  Send,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { SkillIcon } from '@/components/shared/skill-icon'
import { PageHeader } from '@/components/shared/page-header'
import {
  LEVELS,
  LEVEL_DIFFICULTY,
  MCQ_PASS_MARK,
  MCQ_RETAKE_COOLDOWN_HOURS,
  PRACTICAL_PASS_MARK,
  QUESTIONS_PER_ATTEMPT,
} from '@/lib/assessments/config'
import {
  PRACTICAL_SKILLS,
  getPracticalChallenge,
  type PracticalChallenge,
} from '@/lib/assessments/practical-challenges'
import type {
  AssessmentCatalogEntry,
  AssessmentMode,
  IssuedBadge,
  McqReviewQuestion,
  McqStartResponse,
  McqSubmitResponse,
  PracticalSubmitResponse,
  TopicResult,
} from '@/lib/assessments/types'
import { SKILLS } from '@/lib/data/skills'
import type { ProficiencyLevel, SkillId } from '@/lib/types'
import { cn } from '@/lib/utils'
import { PromptText } from './prompt-text'

type Stage = 'select' | 'mcq' | 'practical' | 'results'

type Outcome =
  | { mode: 'mcq'; data: McqSubmitResponse }
  | { mode: 'practical'; data: PracticalSubmitResponse }

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.')
  return data as T
}

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

function formatClock(seconds: number) {
  const s = Math.max(0, seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function AssessmentWorkspace() {
  const [stage, setStage] = useState<Stage>('select')
  const [skillId, setSkillId] = useState<SkillId>('java')
  const [level, setLevel] = useState<ProficiencyLevel>('Beginner')
  const [mode, setMode] = useState<AssessmentMode>('mcq')

  const [catalog, setCatalog] = useState<AssessmentCatalogEntry[] | null>(null)
  const [practicalEnabled, setPracticalEnabled] = useState(false)
  const [catalogError, setCatalogError] = useState<string | null>(null)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Knowledge check state
  const [attempt, setAttempt] = useState<McqStartResponse | null>(null)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [questionIndex, setQuestionIndex] = useState(0)
  const [secondsLeft, setSecondsLeft] = useState(0)
  const clockOffset = useRef(0)
  const submitting = useRef(false)

  // Practical state
  const [code, setCode] = useState('')

  const [outcome, setOutcome] = useState<Outcome | null>(null)

  // Each stage and each question starts at the top, so on small screens the
  // question text is never hidden above the answer options. 'instant' overrides
  // the global smooth scrolling, which the re-render would otherwise interrupt.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [stage, questionIndex])

  const skill = SKILLS.find((item) => item.id === skillId) ?? SKILLS[0]
  const challenge = getPracticalChallenge(skillId, level)

  const loadCatalog = useCallback(async () => {
    try {
      const response = await fetch('/api/assessments', { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to load assessments.')
      setCatalog(data.entries)
      setPracticalEnabled(Boolean(data.practicalEnabled))
      setCatalogError(null)
    } catch (e) {
      setCatalogError(e instanceof Error ? e.message : 'Unable to load assessments.')
    }
  }, [])

  useEffect(() => {
    void loadCatalog()
  }, [loadCatalog])

  const selectedEntry = useMemo(
    () => catalog?.find((e) => e.skillId === skillId && e.level === level && e.mode === mode),
    [catalog, skillId, level, mode]
  )

  // ---------------------------------------------------------------- MCQ flow
  const submitMcq = useCallback(async () => {
    if (!attempt || submitting.current) return
    submitting.current = true
    setBusy(true)
    setError(null)
    try {
      const data = await postJson<McqSubmitResponse>('/api/assessments/submit', {
        attemptId: attempt.attempt.id,
        answers: attempt.questions.map((q) => ({ questionId: q.id, selectedOption: answers[q.id] ?? -1 })),
      })
      setOutcome({ mode: 'mcq', data })
      setStage('results')
      void loadCatalog()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to submit the assessment.')
      submitting.current = false
    } finally {
      setBusy(false)
    }
  }, [attempt, answers, loadCatalog])

  // The deadline comes from the server; the clock offset corrects for a
  // device whose clock is wrong.
  useEffect(() => {
    if (stage !== 'mcq' || !attempt) return
    const deadline = new Date(attempt.attempt.expiresAt).getTime()
    const tick = () => {
      const remaining = Math.ceil((deadline - (Date.now() + clockOffset.current)) / 1000)
      setSecondsLeft(Math.max(0, remaining))
      if (remaining <= 0) void submitMcq()
    }
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [stage, attempt, submitMcq])

  const startMcq = async () => {
    setBusy(true)
    setError(null)
    try {
      const data = await postJson<McqStartResponse>('/api/assessments/start', { skillId, level })
      clockOffset.current = new Date(data.attempt.serverNow).getTime() - Date.now()
      submitting.current = false
      const resumingSameAttempt = attempt?.attempt.id === data.attempt.id
      setAttempt(data)
      if (!resumingSameAttempt) {
        setAnswers({})
        setQuestionIndex(0)
      }
      setStage('mcq')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to start the assessment.')
      void loadCatalog()
    } finally {
      setBusy(false)
    }
  }

  // ---------------------------------------------------------- Practical flow
  const openPractical = () => {
    if (!challenge) return
    setError(null)
    setCode((current) => (current.trim() ? current : challenge.starterCode))
    setStage('practical')
  }

  const submitPractical = async () => {
    setBusy(true)
    setError(null)
    try {
      const data = await postJson<PracticalSubmitResponse>('/api/assessments/practical', { skillId, level, code })
      setOutcome({ mode: 'practical', data })
      setStage('results')
      void loadCatalog()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Evaluation failed. Please try again later.')
    } finally {
      setBusy(false)
    }
  }

  // ---------------------------------------------------------------- Render
  if (stage === 'select') {
    return (
      <AssessmentSelection
        skillId={skillId}
        setSkillId={(id) => {
          setSkillId(id)
          setCode('')
          if (!PRACTICAL_SKILLS.includes(id)) setMode('mcq')
        }}
        level={level}
        setLevel={(l) => {
          setLevel(l)
          setCode('')
        }}
        mode={mode}
        setMode={setMode}
        entry={selectedEntry}
        catalogLoaded={catalog !== null}
        catalogError={catalogError}
        practicalEnabled={practicalEnabled}
        challenge={challenge}
        error={error}
        busy={busy}
        onStart={mode === 'mcq' ? startMcq : openPractical}
      />
    )
  }

  if (stage === 'practical' && challenge) {
    return (
      <PracticalAssessment
        skillName={skill.name}
        challenge={challenge}
        code={code}
        setCode={setCode}
        busy={busy}
        error={error}
        onSubmit={submitPractical}
        onBack={() => {
          setError(null)
          setStage('select')
        }}
      />
    )
  }

  if (stage === 'results' && outcome) {
    return (
      <AssessmentResults
        skillName={skill.name}
        level={level}
        outcome={outcome}
        onDone={() => {
          setOutcome(null)
          setAttempt(null)
          setError(null)
          setStage('select')
        }}
      />
    )
  }

  if (!attempt) return null

  const questions = attempt.questions
  const current = questions[questionIndex]
  const answeredCount = questions.filter((q) => answers[q.id] !== undefined).length

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`${skill.name} assessment`}
        description={`${attempt.assessment.level} · ${LEVEL_DIFFICULTY[attempt.assessment.level]} · ${questions.length} questions · ${attempt.assessment.passMark}% to pass`}
        actions={
          <Badge variant="secondary">
            <ShieldCheck data-icon="inline-start" />
            Verification assessment
          </Badge>
        }
      />

      {error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertTitle>Submission failed</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <Card>
          <CardHeader className="gap-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <SkillIcon skillId={skill.id} />
                <div className="min-w-0">
                  <CardTitle className="text-base">
                    Question {questionIndex + 1} of {questions.length}
                  </CardTitle>
                  <CardDescription className="truncate">{current?.topic}</CardDescription>
                </div>
              </div>
              <Badge variant={secondsLeft < 60 ? 'destructive' : 'outline'} aria-live="polite">
                <Clock3 data-icon="inline-start" />
                {formatClock(secondsLeft)}
              </Badge>
            </div>
            <Progress value={(answeredCount / questions.length) * 100} aria-label="Questions answered" />
          </CardHeader>

          <CardContent className="flex flex-col gap-6">
            <PromptText text={current?.prompt ?? ''} className="text-lg font-semibold leading-snug text-foreground" />
            <div className="grid gap-3" role="radiogroup" aria-label="Answer options">
              {current?.options.map((option, index) => {
                const selected = answers[current.id] === index
                return (
                  <button
                    key={`${current.id}-${index}`}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={busy}
                    onClick={() => setAnswers((prev) => ({ ...prev, [current.id]: index }))}
                    className={cn(
                      'flex items-center gap-3 rounded-lg border p-4 text-left text-sm transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60',
                      selected && 'border-primary bg-primary/5 ring-2 ring-primary/20'
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium',
                        selected && 'border-primary bg-primary text-primary-foreground'
                      )}
                    >
                      {String.fromCharCode(65 + index)}
                    </span>
                    <span className="min-w-0 break-words text-foreground">{option}</span>
                    {selected && <Check className="ml-auto size-4 shrink-0 text-primary" />}
                  </button>
                )
              })}
            </div>
          </CardContent>

          <CardFooter className="flex-wrap justify-between gap-3">
            <Button variant="ghost" disabled={busy} onClick={() => setStage('select')}>
              <ArrowLeft data-icon="inline-start" />
              Leave
            </Button>
            <div className="flex gap-2">
              {questionIndex > 0 && (
                <Button variant="outline" disabled={busy} onClick={() => setQuestionIndex((i) => i - 1)}>
                  Previous
                </Button>
              )}
              {questionIndex < questions.length - 1 ? (
                <Button disabled={busy} onClick={() => setQuestionIndex((i) => i + 1)}>
                  Next
                  <ArrowRight data-icon="inline-end" />
                </Button>
              ) : (
                <Button onClick={() => void submitMcq()} disabled={busy}>
                  {busy ? 'Submitting...' : 'Submit assessment'}
                  <Send data-icon="inline-end" />
                </Button>
              )}
            </div>
          </CardFooter>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Assessment rules</CardTitle>
            <CardDescription>
              {answeredCount} of {questions.length} answered
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm text-muted-foreground">
            <div className="grid grid-cols-5 gap-2" aria-label="Jump to question">
              {questions.map((q, i) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setQuestionIndex(i)}
                  aria-label={`Question ${i + 1}${answers[q.id] !== undefined ? ', answered' : ''}`}
                  className={cn(
                    'h-8 rounded-md border text-xs font-medium',
                    answers[q.id] !== undefined && 'border-primary/40 bg-primary/10 text-foreground',
                    i === questionIndex && 'ring-2 ring-primary/40'
                  )}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            <p className="flex gap-2">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
              Score {attempt.assessment.passMark}% or higher to earn a verified badge.
            </p>
            <p className="flex gap-2">
              <Clock3 className="mt-0.5 size-4 shrink-0 text-primary" />
              The timer is kept by the server. When it ends, your answers are submitted and unanswered questions
              count as incorrect.
            </p>
            <p className="flex gap-2">
              <Lock className="mt-0.5 size-4 shrink-0 text-primary" />
              Leaving does not pause the timer. You can come back to this attempt until it ends.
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
  mode,
  setMode,
  entry,
  catalogLoaded,
  catalogError,
  practicalEnabled,
  challenge,
  error,
  busy,
  onStart,
}: {
  skillId: SkillId
  setSkillId: (value: SkillId) => void
  level: ProficiencyLevel
  setLevel: (value: ProficiencyLevel) => void
  mode: AssessmentMode
  setMode: (value: AssessmentMode) => void
  entry?: AssessmentCatalogEntry
  catalogLoaded: boolean
  catalogError: string | null
  practicalEnabled: boolean
  challenge?: PracticalChallenge
  error: string | null
  busy: boolean
  onStart: () => void
}) {
  const practicalSupported = PRACTICAL_SKILLS.includes(skillId)
  const practicalReady = practicalSupported && practicalEnabled && Boolean(challenge)

  let blocker: string | null = null
  if (catalogLoaded && !catalogError) {
    if (mode === 'practical' && !practicalSupported) {
      blocker = 'Practical challenges are only available for skills with real code execution (currently Python).'
    } else if (mode === 'practical' && !practicalEnabled) {
      blocker = 'Practical evaluation is not switched on for this server yet.'
    } else if (!entry || !entry.available) {
      blocker =
        mode === 'mcq'
          ? 'This knowledge check is not available yet. Its question bank is still being prepared.'
          : 'This practical challenge is not published yet.'
    } else if (entry.nextAttemptAt) {
      blocker = `You can take this again after ${formatWhen(entry.nextAttemptAt)}.`
    }
  }

  const startLabel =
    entry?.hasOpenAttempt && mode === 'mcq'
      ? 'Resume attempt'
      : `Begin ${mode === 'mcq' ? 'knowledge check' : 'practical challenge'}`

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Assessments"
        description="Prove your knowledge and earn level-specific verification badges."
        actions={
          <Badge variant="secondary">
            <BadgeCheck data-icon="inline-start" />
            {MCQ_PASS_MARK}% pass mark
          </Badge>
        }
      />

      <Alert>
        <Lightbulb />
        <AlertTitle>Verification is optional</AlertTitle>
        <AlertDescription>
          You can teach without a badge. A badge shows that you passed a server-graded assessment for that skill and
          level.
        </AlertDescription>
      </Alert>

      {(error || catalogError) && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertTitle>Unable to start</AlertTitle>
          <AlertDescription>{error ?? catalogError}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader>
            <CardTitle>Start an assessment</CardTitle>
            <CardDescription>Choose a skill, a level and a format.</CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-6">
            <label className="flex flex-col gap-2 text-sm font-medium">
              Skill
              <select
                value={skillId}
                onChange={(e) => setSkillId(e.target.value as SkillId)}
                className="h-10 rounded-md border bg-background px-3 font-normal"
              >
                {SKILLS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">Level</span>
              <div className="grid grid-cols-3 gap-2">
                {LEVELS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={level === item}
                    onClick={() => setLevel(item)}
                    className={cn(
                      'rounded-lg border p-3 text-left text-sm transition-colors hover:bg-muted',
                      level === item && 'border-primary bg-primary/5 ring-2 ring-primary/20'
                    )}
                  >
                    <span className="block font-medium">{item}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">{LEVEL_DIFFICULTY[item]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">Format</span>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    {
                      id: 'mcq',
                      title: 'Knowledge check',
                      detail: `${QUESTIONS_PER_ATTEMPT} timed multiple-choice questions`,
                      icon: Terminal,
                      enabled: true,
                    },
                    {
                      id: 'practical',
                      title: 'Practical challenge',
                      detail: practicalSupported
                        ? 'Write code that is run against hidden tests'
                        : 'Not available for this skill yet',
                      icon: Code2,
                      enabled: practicalSupported,
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={mode === item.id}
                    disabled={!item.enabled}
                    onClick={() => setMode(item.id)}
                    className={cn(
                      'flex items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent',
                      mode === item.id && 'border-primary bg-primary/5 ring-2 ring-primary/20'
                    )}
                  >
                    <item.icon className="mt-0.5 size-5 shrink-0 text-primary" />
                    <span>
                      <span className="block text-sm font-medium text-foreground">{item.title}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">{item.detail}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {blocker && (
              <p className="flex gap-2 rounded-md bg-muted p-3 text-sm text-muted-foreground">
                <Lock className="mt-0.5 size-4 shrink-0" />
                {blocker}
              </p>
            )}
          </CardContent>

          <CardFooter>
            <Button
              onClick={onStart}
              disabled={busy || !catalogLoaded || Boolean(blocker) || (mode === 'practical' && !practicalReady)}
            >
              {busy ? 'Starting...' : !catalogLoaded ? 'Loading...' : startLabel}
              {!busy && catalogLoaded && <ArrowRight data-icon="inline-end" />}
            </Button>
          </CardFooter>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">How verification works</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {[
              'Pick the skill and level you want to verify.',
              `Knowledge checks draw ${QUESTIONS_PER_ATTEMPT} random questions from a reviewed bank. Score ${MCQ_PASS_MARK}% or more to pass.`,
              `Practical challenges run your code against hidden tests. All tests must pass (${PRACTICAL_PASS_MARK}%).`,
              `You can retake a knowledge check after ${MCQ_RETAKE_COOLDOWN_HOURS} hours. Every result is saved to your Verification page.`,
            ].map((text, i) => (
              <div key={text} className="flex gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-primary">
                  {i + 1}
                </span>
                <p className="text-sm text-muted-foreground">{text}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function PracticalAssessment({
  skillName,
  challenge,
  code,
  setCode,
  busy,
  error,
  onSubmit,
  onBack,
}: {
  skillName: string
  challenge: PracticalChallenge
  code: string
  setCode: (value: string) => void
  busy: boolean
  error: string | null
  onSubmit: () => void
  onBack: () => void
}) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`${skillName} practical challenge`}
        description={`${challenge.level} · ${LEVEL_DIFFICULTY[challenge.level]} · ${challenge.title}`}
        actions={
          <Badge variant="outline">
            <Code2 data-icon="inline-start" />
            {challenge.language}
          </Badge>
        }
      />

      <Alert>
        <ShieldCheck />
        <AlertTitle>Evaluated in an isolated sandbox</AlertTitle>
        <AlertDescription>
          Your program runs once per hidden test with that test&apos;s input on standard input. Print only the answer;
          do not pass a prompt to input(). Each test has a 3-second limit.
        </AlertDescription>
      </Alert>

      {error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertTitle>Evaluation failed</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{challenge.title}</CardTitle>
            <CardDescription>{challenge.prompt}</CardDescription>
          </CardHeader>
          <CardContent>
            <textarea
              aria-label="Code editor"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              className="min-h-72 w-full resize-y rounded-lg border bg-slate-950 p-4 font-mono text-sm leading-relaxed text-slate-100 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </CardContent>
          <CardFooter className="flex-wrap justify-between gap-3">
            <Button variant="ghost" onClick={onBack} disabled={busy}>
              <ArrowLeft data-icon="inline-start" />
              Back
            </Button>
            <Button onClick={onSubmit} disabled={busy || !code.trim()}>
              {busy ? 'Running hidden tests...' : 'Submit for evaluation'}
              {!busy && <Send data-icon="inline-end" />}
            </Button>
          </CardFooter>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Problem details</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            <div>
              <p className="font-medium">Input</p>
              <p className="mt-1 text-muted-foreground">{challenge.inputFormat}</p>
            </div>
            <div>
              <p className="font-medium">Output</p>
              <p className="mt-1 text-muted-foreground">{challenge.outputFormat}</p>
            </div>
            <div>
              <p className="font-medium">Sample input</p>
              <pre className="mt-1 overflow-x-auto rounded bg-muted p-2 text-xs">{challenge.sampleInput}</pre>
            </div>
            <div>
              <p className="font-medium">Sample output</p>
              <pre className="mt-1 overflow-x-auto rounded bg-muted p-2 text-xs">{challenge.sampleOutput}</pre>
            </div>
            <Separator />
            <p className="text-muted-foreground">
              Test your code on the sample before submitting. Submissions are limited, and each one is saved to your
              history.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

const OUTCOME_LABELS: Record<keyof PracticalSubmitResponse['outcomes'], string> = {
  passed: 'Passed',
  wrong_answer: 'Wrong answer',
  runtime_error: 'Runtime error',
  time_limit: 'Time limit exceeded',
  output_limit: 'Output too large',
}

function AssessmentResults({
  skillName,
  level,
  outcome,
  onDone,
}: {
  skillName: string
  level: ProficiencyLevel
  outcome: Outcome
  onDone: () => void
}) {
  const { result } = outcome.data
  const badge: IssuedBadge | undefined = outcome.data.badge
  const badgeError = outcome.data.badgeError
  const passed = result.passed

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader
        title="Assessment results"
        description={`${skillName} · ${level} · ${outcome.mode === 'mcq' ? 'Knowledge check' : 'Practical challenge'}`}
        actions={
          <Button variant="outline" onClick={onDone}>
            <RotateCcw data-icon="inline-start" />
            Back to assessments
          </Button>
        }
      />

      <Card className={cn('border-2', passed ? 'border-success/30' : 'border-warning/40')}>
        <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
          <span
            className={cn(
              'flex size-14 items-center justify-center rounded-full',
              passed ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning-foreground'
            )}
          >
            {passed ? <CheckCircle2 className="size-7" /> : <XCircle className="size-7" />}
          </span>
          <div>
            <h2 className="text-2xl font-semibold">{passed ? 'Verification badge earned' : 'Not passed yet'}</h2>
            <p className="mt-1 text-muted-foreground">
              {outcome.mode === 'mcq'
                ? `${outcome.data.result.correctCount} of ${outcome.data.result.totalCount} correct. ${result.passMark}% is needed to pass.`
                : `${outcome.data.result.passedTests} of ${outcome.data.result.totalTests} hidden tests passed. ${result.passMark}% is needed to pass.`}
            </p>
          </div>
          <div className="text-5xl font-semibold tracking-tight text-foreground">{result.score}%</div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Badge variant={passed ? 'default' : 'secondary'}>{passed ? 'Passed' : 'Below pass mark'}</Badge>
            {badge && (
              <Badge variant="outline" className="border-success/40 text-success">
                <Award data-icon="inline-start" />
                {badge.badgeCode}
              </Badge>
            )}
          </div>
          {badgeError && <p className="text-sm text-destructive">{badgeError}</p>}
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{outcome.mode === 'mcq' ? 'By topic' : 'Hidden tests'}</CardTitle>
            <CardDescription>
              {outcome.mode === 'mcq' ? 'Where you were strong and what to review.' : 'How your program did on each kind of test.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {outcome.mode === 'mcq'
              ? outcome.data.topicResults.map((t: TopicResult) => (
                  <div key={t.topic} className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className={cn(
                          'flex size-5 shrink-0 items-center justify-center rounded-full',
                          t.correct === t.total ? 'bg-success/15 text-success' : 'bg-destructive/10 text-destructive'
                        )}
                      >
                        {t.correct === t.total ? <Check className="size-3" /> : <XCircle className="size-3" />}
                      </span>
                      <span className="truncate">{t.topic}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {t.correct}/{t.total}
                    </span>
                  </div>
                ))
              : (Object.keys(OUTCOME_LABELS) as (keyof typeof OUTCOME_LABELS)[])
                  .filter((k) => outcome.data.outcomes[k] > 0)
                  .map((k) => (
                    <div key={k} className="flex items-center justify-between text-sm">
                      <span>{OUTCOME_LABELS[k]}</span>
                      <span className="text-xs text-muted-foreground">{outcome.data.outcomes[k]}</span>
                    </div>
                  ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Your record</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
            <p>This result is saved to your history. Badges appear on your profile and in Explore.</p>
            {outcome.mode === 'mcq' && !passed && (
              <p>
                Correct answers are shown only after a pass, to keep the question bank fair. You can try again in{' '}
                {MCQ_RETAKE_COOLDOWN_HOURS} hours with a new set of questions.
              </p>
            )}
            <Button render={<a href="/verification" />} nativeButton={false}>
              View badges and history
              <ArrowRight data-icon="inline-end" />
            </Button>
          </CardContent>
        </Card>
      </div>

      {outcome.mode === 'mcq' && outcome.data.review.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Answer review</CardTitle>
            <CardDescription>Correct answers and explanations for this attempt.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {outcome.data.review.map((q: McqReviewQuestion, idx: number) => (
              <div key={q.id} className="rounded-lg border p-4 text-sm">
                <div className="flex items-start justify-between gap-2 font-medium">
                  <div className="flex min-w-0 gap-1">
                    <span>{idx + 1}.</span>
                    <PromptText text={q.prompt} />
                  </div>
                  <Badge variant={q.isCorrect ? 'default' : 'secondary'} className="shrink-0">
                    {q.isCorrect ? 'Correct' : 'Incorrect'}
                  </Badge>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Your answer:{' '}
                  <span className="font-medium text-foreground">
                    {q.selectedOption >= 0 ? q.options[q.selectedOption] : 'Not answered'}
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Correct answer: <span className="font-medium text-foreground">{q.options[q.correctOption]}</span>
                </p>
                {q.explanation && <p className="mt-2 text-xs text-muted-foreground">{q.explanation}</p>}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
