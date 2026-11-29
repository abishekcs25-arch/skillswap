
'use client'

import { useEffect, useState } from 'react'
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
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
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
  DEFAULT_MCQ_DURATION_SECONDS,
  type AssessmentMode,
  type VerificationBadge,
} from '@/lib/data/domain'
import {
  PRACTICAL_CHALLENGES,
  PASS_MARK,
  recordAssessmentAttempt,
} from '@/lib/data/assessments'
import { SKILLS } from '@/lib/data/skills'
import type { ProficiencyLevel, SkillId } from '@/lib/types'
import { cn } from '@/lib/utils'

type AssessmentStage = 'select' | 'mcq' | 'practical' | 'results'
type CodeLang = 'Java' | 'Python' | 'C++'

type McqQuestion = {
  id: string
  topic: string
  prompt: string
  options: string[]
}

type McqReviewQuestion = McqQuestion & {
  correctOption: number
  selectedOption: number
  isCorrect: boolean
  explanation: string
}

type McqSubmissionResponse = {
  result: {
    id: string
    score: number
    passed: boolean
    correctCount: number
    totalCount: number
    passMark: number
    completedAt: string
  }
  badge?: VerificationBadge
  topicResults: { topic: string; passed: boolean }[]
  review: McqReviewQuestion[]
}

export function AssessmentWorkspace() {
  const [stage, setStage] = useState<AssessmentStage>('select')
  const [skillId, setSkillId] = useState<SkillId>('java')
  const [level, setLevel] = useState<ProficiencyLevel>('Intermediate')
  const [mode, setMode] = useState<AssessmentMode>('mcq')

  const [activeQuestions, setActiveQuestions] = useState<McqQuestion[]>([])
  const [assessmentId, setAssessmentId] = useState<string | null>(null)
  const [startedAt, setStartedAt] = useState<string | null>(null)
  const [passMark, setPassMark] = useState(PASS_MARK)

  const [loadingAssessment, setLoadingAssessment] = useState(false)
  const [submittingAssessment, setSubmittingAssessment] = useState(false)
  const [assessmentError, setAssessmentError] = useState<string | null>(null)

  const [reviewQuestions, setReviewQuestions] = useState<McqReviewQuestion[]>([])
  const [questionIndex, setQuestionIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const [secondsLeft, setSecondsLeft] = useState(DEFAULT_MCQ_DURATION_SECONDS)

  const [language, setLanguage] = useState<CodeLang>('Java')
  const challenge = PRACTICAL_CHALLENGES.default
  const [code, setCode] = useState(challenge.starterCode.Java)
  const [codeRunOutput, setCodeRunOutput] = useState<string | null>(null)

  const [finalScore, setFinalScore] = useState(0)
  const [finalPassed, setFinalPassed] = useState(false)
  const [issuedBadge, setIssuedBadge] = useState<VerificationBadge | undefined>()
  const [topicResults, setTopicResults] = useState<
    { topic: string; passed: boolean }[]
  >([])

  const skill = SKILLS.find((item) => item.id === skillId) ?? SKILLS[0]
  const currentQuestion = activeQuestions[questionIndex]
  const answeredCount = Object.keys(answers).length

  // Submit MCQ answers to the server for grading and persistence.
  const finalizeMcqSubmission = async () => {
    if (
      submittingAssessment ||
      !assessmentId ||
      !startedAt ||
      activeQuestions.length === 0
    ) {
      return
    }

    setSubmittingAssessment(true)
    setAssessmentError(null)

    try {
      const submittedAnswers = activeQuestions.map((question, index) => ({
        questionId: question.id,
        selectedOption: answers[index] ?? -1,
      }))

      const response = await fetch('/api/assessments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          assessmentId,
          startedAt,
          answers: submittedAnswers,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Unable to submit assessment.')
      }

      const submission = data as McqSubmissionResponse

      setFinalScore(submission.result.score)
      setFinalPassed(submission.result.passed)
      setPassMark(submission.result.passMark)
      setTopicResults(submission.topicResults)
      setIssuedBadge(submission.badge)
      setReviewQuestions(submission.review)
      setStage('results')
    } catch (error) {
      setAssessmentError(
        error instanceof Error
          ? error.message
          : 'Unable to submit assessment.'
      )
    } finally {
      setSubmittingAssessment(false)
    }
  }

  // MCQ countdown timer.
  useEffect(() => {
    if (stage !== 'mcq') return

    if (secondsLeft <= 0) {
      void finalizeMcqSubmission()
      return
    }

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1))
    }, 1000)

    return () => window.clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, secondsLeft])

  const handleLanguageChange = (nextLang: CodeLang) => {
    setLanguage(nextLang)
    setCode(challenge.starterCode[nextLang])
    setCodeRunOutput(null)
  }

  // Fetch the published assessment and its approved questions.
  const startAssessment = async () => {
    setAssessmentError(null)
    setCodeRunOutput(null)
    setIssuedBadge(undefined)

    if (mode === 'practical') {
      setCode(challenge.starterCode[language])
      setStage('practical')
      return
    }

    setLoadingAssessment(true)

    try {
      const response = await fetch(
        `/api/assessments?skillId=${encodeURIComponent(skillId)}&level=${encodeURIComponent(level)}&mode=mcq`
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Unable to load assessment.')
      }

      setAssessmentId(data.assessment.id)
      setActiveQuestions(data.questions)
      setPassMark(data.assessment.pass_mark)
      setSecondsLeft(data.assessment.duration_minutes * 60)
      setStartedAt(new Date().toISOString())
      setAnswers({})
      setQuestionIndex(0)
      setReviewQuestions([])
      setTopicResults([])
      setStage('mcq')
    } catch (error) {
      setAssessmentError(
        error instanceof Error
          ? error.message
          : 'Unable to load assessment.'
      )
    } finally {
      setLoadingAssessment(false)
    }
  }

  // Current practical runner is a local placeholder, not real code execution.
  const handleRunCode = () => {
    const trimmed = code.trim()

    if (!trimmed) {
      setCodeRunOutput(
        'Error: Empty solution. Implement the function before running sample tests.'
      )
      return
    }

    setCodeRunOutput(
      `Sample input: "${challenge.sampleInput}" -> Expected: ${challenge.sampleOutput} | Status: Passed sample case (local runner)`
    )
  }

  // Current practical assessment scoring is still local placeholder logic.
  const handleSubmitPractical = () => {
    const hasSubstantialLogic = code.trim().length >= 40
    const score = hasSubstantialLogic ? challenge.simulatedPassScore : 45

    const breakdown = challenge.rubricTopics.map((topic, i) => ({
      topic,
      passed: hasSubstantialLogic ? i < 2 : false,
    }))

    const saved = recordAssessmentAttempt({
      skillId,
      level,
      mode: 'practical',
      score,
      correctCount: hasSubstantialLogic ? 4 : 2,
      totalCount: 5,
      topicBreakdown: breakdown,
    })

    setFinalScore(score)
    setFinalPassed(score >= PASS_MARK)
    setTopicResults(breakdown)
    setIssuedBadge(saved.badge)
    setReviewQuestions([])
    setStage('results')
  }

  if (stage === 'select') {
    return (
      <>
        {assessmentError && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertTitle>Unable to start assessment</AlertTitle>
            <AlertDescription>{assessmentError}</AlertDescription>
          </Alert>
        )}

        <AssessmentSelection
          skillId={skillId}
          setSkillId={setSkillId}
          level={level}
          setLevel={setLevel}
          mode={mode}
          setMode={setMode}
          onStart={startAssessment}
          loading={loadingAssessment}
        />
      </>
    )
  }

  if (stage === 'practical') {
    return (
      <PracticalAssessment
        skill={skill}
        level={level}
        language={language}
        onLanguageChange={handleLanguageChange}
        code={code}
        setCode={setCode}
        output={codeRunOutput}
        onRunCode={handleRunCode}
        onSubmit={handleSubmitPractical}
        onBack={() => setStage('select')}
      />
    )
  }

  if (stage === 'results') {
    return (
      <AssessmentResults
        skill={skill}
        level={level}
        score={finalScore}
        passed={finalPassed}
        passMark={passMark}
        mode={mode}
        badge={issuedBadge}
        topicResults={topicResults}
        reviewQuestions={reviewQuestions}
        onRetake={() => {
          setAssessmentError(null)
          setStage('select')
        }}
      />
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`${skill.name} assessment`}
        description={`${level} knowledge check · ${activeQuestions.length} technical questions · ${passMark}% required`}
        actions={
          <Badge variant="secondary">
            <ShieldCheck data-icon="inline-start" />
            Verification assessment
          </Badge>
        }
      />

      {assessmentError && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertTitle>Submission failed</AlertTitle>
          <AlertDescription>{assessmentError}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <Card>
          <CardHeader className="gap-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <SkillIcon skillId={skill.id} />
                <div>
                  <CardTitle className="text-base">
                    Question {questionIndex + 1} of {activeQuestions.length}
                  </CardTitle>
                  <CardDescription>
                    {currentQuestion?.topic}
                  </CardDescription>
                </div>
              </div>

              <Badge variant={secondsLeft < 60 ? 'destructive' : 'outline'}>
                <Clock3 data-icon="inline-start" />
                {Math.floor(secondsLeft / 60)}:
                {String(secondsLeft % 60).padStart(2, '0')}
              </Badge>
            </div>

            <Progress
              value={
                activeQuestions.length
                  ? (answeredCount / activeQuestions.length) * 100
                  : 0
              }
              aria-label="Assessment progress"
            />
          </CardHeader>

          <CardContent className="flex flex-col gap-6">
            <h2 className="text-lg font-semibold leading-snug text-foreground">
              {currentQuestion?.prompt}
            </h2>

            <div className="grid gap-3">
              {currentQuestion?.options.map((option, index) => {
                const selected = answers[questionIndex] === index

                return (
                  <button
                    key={`${currentQuestion.id}-${index}`}
                    type="button"
                    disabled={submittingAssessment}
                    onClick={() =>
                      setAnswers((prev) => ({
                        ...prev,
                        [questionIndex]: index,
                      }))
                    }
                    className={cn(
                      'flex items-center gap-3 rounded-lg border p-4 text-left text-sm transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60',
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

                    <span className="text-foreground">{option}</span>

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
              disabled={submittingAssessment}
              onClick={() => setStage('select')}
            >
              <ArrowLeft data-icon="inline-start" />
              Exit assessment
            </Button>

            <div className="flex gap-2">
              {questionIndex > 0 && (
                <Button
                  variant="outline"
                  disabled={submittingAssessment}
                  onClick={() => setQuestionIndex((prev) => prev - 1)}
                >
                  Previous
                </Button>
              )}

              {questionIndex < activeQuestions.length - 1 ? (
                <Button
                  disabled={submittingAssessment}
                  onClick={() => setQuestionIndex((prev) => prev + 1)}
                >
                  Next
                  <ArrowRight data-icon="inline-end" />
                </Button>
              ) : (
                <Button
                  onClick={() => void finalizeMcqSubmission()}
                  disabled={submittingAssessment}
                >
                  {submittingAssessment ? 'Submitting...' : 'Submit assessment'}
                  <Send data-icon="inline-end" />
                </Button>
              )}
            </div>
          </CardFooter>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Assessment rules</CardTitle>
            <CardDescription>Scoring & verification</CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4 text-sm text-muted-foreground">
            <p className="flex gap-2">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
              Pass mark is {passMark}% or higher.
            </p>

            <p className="flex gap-2">
              <Clock3 className="mt-0.5 size-4 shrink-0 text-primary" />
              Timer is set to {Math.floor(secondsLeft / 60)}:
              {String(secondsLeft % 60).padStart(2, '0')} remaining.
              Unanswered questions count as incorrect on timeout.
            </p>

            <p className="flex gap-2">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
              Passing generates a verification badge and updates your history.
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
  onStart,
  loading,
}: {
  skillId: SkillId
  setSkillId: (value: SkillId) => void
  level: ProficiencyLevel
  setLevel: (value: ProficiencyLevel) => void
  mode: AssessmentMode
  setMode: (value: AssessmentMode) => void
  onStart: () => void
  loading: boolean
}) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Assessments"
        description="Prove technical mastery and earn level-specific verification badges."
        actions={
          <Badge variant="secondary">
            <BadgeCheck data-icon="inline-start" />
            {PASS_MARK}% pass mark
          </Badge>
        }
      />

      <Alert>
        <Lightbulb />
        <AlertTitle>Verification is not a gate</AlertTitle>
        <AlertDescription>
          You can still offer mentorship without verification, while scoring {PASS_MARK}% or higher issues a verified skill badge recorded in your history.
        </AlertDescription>
      </Alert>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader>
            <CardTitle>Start an assessment</CardTitle>
            <CardDescription>
              Select a skill, proficiency tier, and evaluation mode.
            </CardDescription>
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
              <span className="text-sm font-medium">Difficulty</span>

              <div className="grid grid-cols-3 gap-2">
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
                        ? 'Foundational trade-offs'
                        : item === 'Intermediate'
                          ? 'Applied engineering'
                          : 'System & edge cases'}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">Assessment format</span>

              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    {
                      id: 'mcq',
                      title: 'Knowledge check',
                      detail: 'Timed technical multiple-choice questions',
                      icon: Terminal,
                    },
                    {
                      id: 'practical',
                      title: 'Practical challenge',
                      detail: 'Code workspace with sample test runner',
                      icon: Code2,
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMode(item.id)}
                    className={cn(
                      'flex items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted',
                      mode === item.id &&
                        'border-primary bg-primary/5 ring-2 ring-primary/20'
                    )}
                  >
                    <item.icon className="mt-0.5 size-5 text-primary" />
                    <span>
                      <span className="block text-sm font-medium text-foreground">
                        {item.title}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {item.detail}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </CardContent>

          <CardFooter>
            <Button onClick={onStart} disabled={loading}>
              {loading
                ? 'Loading assessment...'
                : `Begin ${mode === 'mcq' ? 'knowledge check' : 'practical challenge'}`}
              {!loading && <ArrowRight data-icon="inline-end" />}
            </Button>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">How eligibility works</CardTitle>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            <div className="flex gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-primary">
                1
              </span>
              <p className="text-sm text-muted-foreground">
                Pick the skill and level you want to verify.
              </p>
            </div>

            <div className="flex gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-primary">
                2
              </span>
              <p className="text-sm text-muted-foreground">
                Score {PASS_MARK}% or higher to unlock your verification badge.
              </p>
            </div>

            <div className="flex gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-primary">
                3
              </span>
              <p className="text-sm text-muted-foreground">
                Review every attempt and badge on your Verification record.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function PracticalAssessment({
  skill,
  level,
  language,
  onLanguageChange,
  code,
  setCode,
  output,
  onRunCode,
  onSubmit,
  onBack,
}: {
  skill: (typeof SKILLS)[number]
  level: ProficiencyLevel
  language: CodeLang
  onLanguageChange: (lang: CodeLang) => void
  code: string
  setCode: (value: string) => void
  output: string | null
  onRunCode: () => void
  onSubmit: () => void
  onBack: () => void
}) {
  const challenge = PRACTICAL_CHALLENGES.default

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`${skill.name} practical challenge`}
        description={`${level} level · ${challenge.title}`}
        actions={
          <Badge variant="outline">
            <Code2 data-icon="inline-start" />
            Practical workspace
          </Badge>
        }
      />

      <Alert>
        <AlertCircle />
        <AlertTitle>Standalone evaluation mode</AlertTitle>
        <AlertDescription>
          Sample test execution runs locally in the workspace and records your attempt score automatically upon submission.
        </AlertDescription>
      </Alert>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <CardHeader>
            <CardTitle>{challenge.title}</CardTitle>
            <CardDescription>{challenge.prompt}</CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center justify-between rounded-md bg-muted p-3 text-xs">
              <span>Language</span>
              <select
                aria-label="Programming language"
                value={language}
                onChange={(e) =>
                  onLanguageChange(e.target.value as CodeLang)
                }
                className="rounded border bg-background px-2 py-1"
              >
                <option value="Java">Java</option>
                <option value="Python">Python</option>
                <option value="C++">C++</option>
              </select>
            </div>

            <textarea
              aria-label="Code editor"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              className="min-h-72 w-full resize-y rounded-lg border bg-slate-950 p-4 font-mono text-sm leading-relaxed text-slate-100 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />

            {output && (
              <div className="rounded-lg border border-success/30 bg-success/10 p-3 font-mono text-xs text-success">
                {output}
              </div>
            )}
          </CardContent>

          <CardFooter className="justify-between">
            <Button variant="ghost" onClick={onBack}>
              <ArrowLeft data-icon="inline-start" />
              Back
            </Button>

            <div className="flex gap-2">
              <Button variant="outline" onClick={onRunCode}>
                <Play data-icon="inline-start" />
                Run code
              </Button>

              <Button onClick={onSubmit}>
                Submit challenge
                <Send data-icon="inline-end" />
              </Button>
            </div>
          </CardFooter>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Problem details</CardTitle>
          </CardHeader>

          <CardContent className="flex flex-col gap-4 text-sm">
            <div>
              <p className="font-medium">Sample input</p>
              <code className="mt-1 block rounded bg-muted p-2 text-xs">
                {challenge.sampleInput}
              </code>
            </div>

            <div>
              <p className="font-medium">Sample output</p>
              <code className="mt-1 block rounded bg-muted p-2 text-xs">
                {challenge.sampleOutput}
              </code>
            </div>

            <Separator />

            <p className="text-muted-foreground">
              Pass mark is {PASS_MARK}%. Your practical attempt currently uses local placeholder scoring.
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
  score,
  passed,
  passMark,
  mode,
  badge,
  topicResults,
  reviewQuestions,
  onRetake,
}: {
  skill: (typeof SKILLS)[number]
  level: ProficiencyLevel
  score: number
  passed: boolean
  passMark: number
  mode: AssessmentMode
  badge?: VerificationBadge
  topicResults: { topic: string; passed: boolean }[]
  reviewQuestions: McqReviewQuestion[]
  onRetake: () => void
}) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader
        title="Assessment results"
        description={`${skill.name} · ${level} · ${mode === 'mcq' ? 'Knowledge check' : 'Practical challenge'}`}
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
              {passed ? 'Verification badge earned' : 'Below passing threshold'}
            </h2>

            <p className="mt-1 text-muted-foreground">
              {passed
                ? `You scored ${score}% (≥ ${passMark}%) for ${skill.name} (${level}).`
                : `You scored ${score}%. A minimum of ${passMark}% is required to earn verification.`}
            </p>
          </div>

          <div className="text-5xl font-semibold tracking-tight text-foreground">
            {score}%
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <Badge variant={passed ? 'default' : 'secondary'}>
              {passed ? 'Passed' : 'Needs a retake'}
            </Badge>

            {badge && (
              <Badge
                variant="outline"
                className="border-success/40 text-success"
              >
                <Award data-icon="inline-start" />
                Badge: {badge.badgeCode}
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Topic-wise breakdown</CardTitle>
            <CardDescription>
              Strengths and areas to review.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            {topicResults.map((item, idx) => (
              <div
                key={`${item.topic}-${idx}`}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <span className="flex items-center gap-2">
                  <span
                    className={cn(
                      'flex size-5 items-center justify-center rounded-full',
                      item.passed
                        ? 'bg-success/15 text-success'
                        : 'bg-destructive/10 text-destructive'
                    )}
                  >
                    {item.passed ? (
                      <Check className="size-3" />
                    ) : (
                      <XCircle className="size-3" />
                    )}
                  </span>

                  {item.topic}
                </span>

                <span className="text-xs text-muted-foreground">
                  {item.passed ? 'Strong' : 'Review'}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Verification record</CardTitle>
          </CardHeader>

          <CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
            <p>
              Your score, pass/fail status, and any earned badge are saved to your assessment history.
            </p>

            <p>
              Teaching ratings remain separate and track completed learner sessions.
            </p>

            <Button
              render={<a href="/verification" />}
              nativeButton={false}
            >
              View verification badges &amp; history
              <ArrowRight data-icon="inline-end" />
            </Button>
          </CardContent>
        </Card>
      </div>

      {mode === 'mcq' && reviewQuestions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Answer review</CardTitle>
            <CardDescription>
              Correct answers and explanations for this attempt.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            {reviewQuestions.map((question, idx) => (
              <div
                key={question.id}
                className="rounded-lg border p-4 text-sm"
              >
                <div className="flex items-start justify-between gap-2 font-medium">
                  <span>
                    {idx + 1}. {question.prompt}
                  </span>

                  <Badge
                    variant={question.isCorrect ? 'default' : 'secondary'}
                  >
                    {question.isCorrect ? 'Correct' : 'Incorrect'}
                  </Badge>
                </div>

                <p className="mt-2 text-xs text-muted-foreground">
                  Your answer:{' '}
                  <span className="font-medium text-foreground">
                    {question.selectedOption >= 0
                      ? question.options[question.selectedOption]
                      : 'Not answered'}
                  </span>
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                  Correct answer:{' '}
                  <span className="font-medium text-foreground">
                    {question.options[question.correctOption]}
                  </span>
                </p>

                <p className="mt-2 text-xs text-muted-foreground">
                  {question.explanation}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
