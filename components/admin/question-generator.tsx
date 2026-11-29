'use client'

import { useState } from 'react'
import {
  AlertTriangle,
  Check,
  Copy,
  Loader2,
  Save,
  Sparkles,
  WandSparkles,
} from 'lucide-react'
import { toast } from 'sonner'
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { PageHeader } from '@/components/shared/page-header'
import { appendApprovedQuestions } from '@/lib/data/assessments'
import type { ProficiencyLevel, SkillId } from '@/lib/types'

type GeneratedQuestion = {
  prompt: string
  options: [string, string, string, string] | string[]
  correctAnswer: number
  explanation: string
  topic: string
}

const DEMO_QUESTIONS: GeneratedQuestion[] = [
  {
    topic: 'JVM Collections & Ordering',
    prompt:
      'Which collection maintains unique elements in insertion order while providing O(1) average lookup and removal?',
    options: ['HashSet', 'LinkedHashSet', 'TreeSet', 'CopyOnWriteArrayList'],
    correctAnswer: 1,
    explanation:
      'LinkedHashSet backs a hash table with a doubly-linked list, preserving insertion order with O(1) average operations.',
  },
  {
    topic: 'Concurrency & Mutual Exclusion',
    prompt:
      'What does acquiring an intrinsic monitor lock via `synchronized` guarantee for shared mutable fields?',
    options: [
      'Lock-free progress across all threads',
      'Mutual exclusion and a happens-before memory visibility edge on lock release/acquire',
      'Automatic deadlock prevention across nested locks',
      'Thread-local copies of shared objects',
    ],
    correctAnswer: 1,
    explanation:
      'Entering and exiting a synchronized block enforces mutual exclusion and establishes happens-before visibility in the JMM.',
  },
]

function mapSkillToId(skillLabel: string): SkillId {
  const normalized = skillLabel.toLowerCase()
  if (normalized.includes('python')) return 'python'
  if (normalized.includes('dbms')) return 'dbms'
  return 'java'
}

export function QuestionGenerator() {
  const [skill, setSkill] = useState('Java')
  const [level, setLevel] = useState('Intermediate')
  const [count, setCount] = useState('4')
  const [context, setContext] = useState(
    'Focus on non-trivial engineering trade-offs, edge cases, and practical debugging scenarios.'
  )
  const [questions, setQuestions] = useState<GeneratedQuestion[]>(DEMO_QUESTIONS)
  const [approvedKeys, setApprovedKeys] = useState<string[]>([])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function generateQuestions() {
    setErrorMessage(null)
    const numericCount = Number(count)
    if (!Number.isInteger(numericCount) || numericCount < 1 || numericCount > 10) {
      const msg = 'Please enter a valid question count between 1 and 10.'
      setErrorMessage(msg)
      toast.error('Invalid input', { description: msg })
      return
    }

    setLoading(true)
    try {
      const response = await fetch('/api/admin/generate-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skill,
          level,
          count: numericCount,
          context,
        }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data?.error || `Request failed with status ${response.status}`)
      }
      if (!Array.isArray(data?.questions) || data.questions.length === 0) {
        throw new Error('Generator returned no valid questions.')
      }
      setQuestions(data.questions)
      setApprovedKeys([])
      toast.success('Questions generated', {
        description: `${data.questions.length} ${skill} (${level}) drafts are ready for review.`,
      })
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unexpected error while generating questions.'
      setErrorMessage(message)
      toast.error('Generation failed', { description: message })
    } finally {
      setLoading(false)
    }
  }

  function approveQuestion(question: GeneratedQuestion, index: number) {
    const key = `${question.topic}-${index}`
    if (approvedKeys.includes(key)) {
      toast.info('Already approved', { description: 'This draft is already in the question bank.' })
      return
    }

    const safeOptions: [string, string, string, string] = [
      question.options[0] ?? 'Option A',
      question.options[1] ?? 'Option B',
      question.options[2] ?? 'Option C',
      question.options[3] ?? 'Option D',
    ]

    appendApprovedQuestions(
      [
        {
          topic: question.topic,
          prompt: question.prompt,
          options: safeOptions,
          answer:
            question.correctAnswer >= 0 && question.correctAnswer <= 3
              ? question.correctAnswer
              : 0,
          explanation: question.explanation,
        },
      ],
      mapSkillToId(skill),
      (level as ProficiencyLevel) || 'Intermediate'
    )

    setApprovedKeys((prev) => [...prev, key])
    toast.success('Question approved', {
      description: `Added "${question.topic}" to the active assessment question bank.`,
    })
  }

  function copyQuestion(question: GeneratedQuestion) {
    const formatted = `${question.prompt}\n\n${question.options
      .map((option, idx) => `${String.fromCharCode(65 + idx)}. ${option}`)
      .join('\n')}\n\nAnswer: ${question.options[question.correctAnswer]}\nExplanation: ${question.explanation}`
    navigator.clipboard?.writeText(formatted)
    toast.success('Question copied')
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="AI question generator"
        description="Draft rigorous assessment questions, test error states, and approve items into the bank."
        actions={
          <Badge variant="secondary">
            <Sparkles data-icon="inline-start" />
            AI-assisted authoring
          </Badge>
        }
      />

      {errorMessage && (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>Generation error</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Generation brief</CardTitle>
            <CardDescription>Specify target skill, level, count, and focus.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="generator-skill">Skill</Label>
              <select
                id="generator-skill"
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
                className="h-10 rounded-md border bg-background px-3 text-sm"
              >
                <option>Java</option>
                <option>Python</option>
                <option>Data Structures</option>
                <option>Machine Learning</option>
                <option>DBMS</option>
                <option>C++</option>
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="generator-level">Level</Label>
              <select
                id="generator-level"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className="h-10 rounded-md border bg-background px-3 text-sm"
              >
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="generator-count">Question count</Label>
              <Input
                id="generator-count"
                type="number"
                min="1"
                max="10"
                value={count}
                onChange={(e) => setCount(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="generator-context">Admin guidance</Label>
              <Textarea
                id="generator-context"
                value={context}
                onChange={(e) => setContext(e.target.value)}
                rows={5}
              />
            </div>
          </CardContent>
          <CardFooter>
            <Button className="w-full" onClick={generateQuestions} disabled={loading}>
              {loading ? (
                <Loader2 className="animate-spin" data-icon="inline-start" />
              ) : (
                <WandSparkles data-icon="inline-start" />
              )}
              {loading ? 'Generating...' : 'Generate questions'}
            </Button>
          </CardFooter>
        </Card>

        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Review queue</h2>
              <p className="text-sm text-muted-foreground">
                Approve drafts to publish them into the live session question bank.
              </p>
            </div>
            <Badge variant="outline">{questions.length} drafts</Badge>
          </div>

          {questions.map((question, index) => {
            const isApproved = approvedKeys.includes(`${question.topic}-${index}`)
            return (
              <Card key={`${question.topic}-${index}`}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardTitle className="text-base">
                        {index + 1}. {question.prompt}
                      </CardTitle>
                      <CardDescription className="mt-1">
                        Topic: {question.topic}
                      </CardDescription>
                    </div>
                    <Badge variant={isApproved ? 'default' : 'secondary'}>
                      {isApproved ? 'Approved' : 'Draft'}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <div className="grid gap-2 sm:grid-cols-2">
                    {question.options.map((option, optionIndex) => (
                      <div
                        key={option}
                        className={`flex items-center gap-2 rounded-md border p-3 text-sm ${
                          optionIndex === question.correctAnswer
                            ? 'border-success/40 bg-success/5'
                            : ''
                        }`}
                      >
                        <span className="flex size-5 items-center justify-center rounded-full border text-[11px]">
                          {String.fromCharCode(65 + optionIndex)}
                        </span>
                        {option}
                        {optionIndex === question.correctAnswer && (
                          <Check className="ml-auto size-4 text-success" />
                        )}
                      </div>
                    ))}
                  </div>
                  <Separator />
                  <div className="rounded-lg bg-muted/50 p-3 text-sm">
                    <span className="font-medium">Answer explanation: </span>
                    <span className="text-muted-foreground">{question.explanation}</span>
                  </div>
                </CardContent>
                <CardFooter className="justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => copyQuestion(question)}>
                    <Copy data-icon="inline-start" />
                    Copy
                  </Button>
                  <Button
                    variant={isApproved ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => approveQuestion(question, index)}
                  >
                    <Save data-icon="inline-start" />
                    {isApproved ? 'Approved' : 'Approve draft'}
                  </Button>
                </CardFooter>
              </Card>
            )
          })}
        </div>
      </div>
    </div>
  )
}