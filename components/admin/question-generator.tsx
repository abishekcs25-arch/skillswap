'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Loader2, Plus, Save, Sparkles, Trash2, WandSparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { PageHeader } from '@/components/shared/page-header'
import { LEVELS, LEVEL_DIFFICULTY, MIN_POOL_SIZE } from '@/lib/assessments/config'
import { checkQuestion, type QuestionDraft } from '@/lib/assessments/question-rules'
import { SKILLS } from '@/lib/data/skills'
import type { ProficiencyLevel, SkillId } from '@/lib/types'
import { cn } from '@/lib/utils'

interface DraftItem extends QuestionDraft {
  key: string
  origin: 'claude' | 'manual'
  state: 'draft' | 'saving' | 'saved'
}

const emptyDraft = (origin: DraftItem['origin']): DraftItem => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  origin,
  state: 'draft',
  topic: '',
  prompt: '',
  options: ['', '', '', ''],
  correctOption: -1,
  explanation: '',
})

export function QuestionGenerator() {
  const [skillId, setSkillId] = useState<SkillId>('java')
  const [level, setLevel] = useState<ProficiencyLevel>('Beginner')
  const [count, setCount] = useState('5')
  const [focus, setFocus] = useState('')
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [generatorEnabled, setGeneratorEnabled] = useState(false)
  const [drafts, setDrafts] = useState<DraftItem[]>([])
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadCounts = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/questions', { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to load the question bank.')
      setCounts(data.counts ?? {})
      setGeneratorEnabled(Boolean(data.generatorEnabled))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load the question bank.')
    }
  }, [])

  useEffect(() => {
    void loadCounts()
  }, [loadCounts])

  const poolSize = counts[`${skillId}:${level}`] ?? 0
  const skillName = SKILLS.find((s) => s.id === skillId)?.name ?? skillId
  const pending = useMemo(() => drafts.filter((d) => d.state !== 'saved').length, [drafts])

  const update = (key: string, patch: Partial<DraftItem>) =>
    setDrafts((list) => list.map((d) => (d.key === key ? { ...d, ...patch } : d)))

  async function generate() {
    const n = Number(count)
    if (!Number.isInteger(n) || n < 1 || n > 10) {
      setError('Ask for between 1 and 10 drafts.')
      return
    }
    setGenerating(true)
    setError(null)
    try {
      const response = await fetch('/api/admin/generate-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skillId, level, count: n, focus }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Generation failed.')
      const created: DraftItem[] = (data.questions as QuestionDraft[]).map((q) => ({
        ...emptyDraft('claude'),
        ...q,
      }))
      setDrafts((list) => [...created, ...list])
      toast.success(`${created.length} drafts ready for review`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Generation failed.')
    } finally {
      setGenerating(false)
    }
  }

  async function approve(draft: DraftItem) {
    update(draft.key, { state: 'saving' })
    try {
      const response = await fetch('/api/admin/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skillId,
          level,
          question: {
            topic: draft.topic,
            prompt: draft.prompt,
            options: draft.options,
            correctOption: draft.correctOption,
            explanation: draft.explanation,
          },
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to save the question.')
      update(draft.key, { state: 'saved' })
      toast.success('Question saved to the bank')
      void loadCounts()
    } catch (e) {
      update(draft.key, { state: 'draft' })
      toast.error('Not saved', { description: e instanceof Error ? e.message : undefined })
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Question bank"
        description="Draft, review and approve knowledge-check questions. Only approved questions are used in assessments."
        actions={
          <Badge variant="secondary">
            {poolSize} approved · {skillName} {level}
          </Badge>
        }
      />

      {error && (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>Something went wrong</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <Card className="h-fit">
            <CardHeader>
              <CardTitle className="text-base">Target</CardTitle>
              <CardDescription>
                Questions are saved to this skill and level. Members need at least {MIN_POOL_SIZE} approved questions
                before the knowledge check opens.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="bank-skill">Skill</Label>
                <select
                  id="bank-skill"
                  value={skillId}
                  onChange={(e) => setSkillId(e.target.value as SkillId)}
                  className="h-10 rounded-md border bg-background px-3 text-sm"
                >
                  {SKILLS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="bank-level">Level</Label>
                <select
                  id="bank-level"
                  value={level}
                  onChange={(e) => setLevel(e.target.value as ProficiencyLevel)}
                  className="h-10 rounded-md border bg-background px-3 text-sm"
                >
                  {LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l} ({LEVEL_DIFFICULTY[l]})
                    </option>
                  ))}
                </select>
              </div>
            </CardContent>
          </Card>

          <Card className="h-fit">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="size-4" />
                Draft with Claude
              </CardTitle>
              <CardDescription>
                Claude writes drafts only. Check every answer yourself before approving.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {!generatorEnabled && (
                <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">
                  Drafting is off because ANTHROPIC_API_KEY is not set on the server. You can still write questions by
                  hand.
                </p>
              )}
              <div className="flex flex-col gap-2">
                <Label htmlFor="bank-count">Number of drafts</Label>
                <Input id="bank-count" type="number" min="1" max="10" value={count} onChange={(e) => setCount(e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="bank-focus">Focus (optional)</Label>
                <Textarea
                  id="bank-focus"
                  rows={3}
                  value={focus}
                  maxLength={500}
                  placeholder="For example: hashing and collision handling"
                  onChange={(e) => setFocus(e.target.value)}
                />
              </div>
            </CardContent>
            <CardFooter className="flex-col gap-2">
              <Button className="w-full" onClick={generate} disabled={generating || !generatorEnabled}>
                {generating ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <WandSparkles data-icon="inline-start" />}
                {generating ? 'Drafting...' : 'Draft questions'}
              </Button>
              <Button variant="outline" className="w-full" onClick={() => setDrafts((list) => [emptyDraft('manual'), ...list])}>
                <Plus data-icon="inline-start" />
                Write a question
              </Button>
            </CardFooter>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Review queue</h2>
              <p className="text-sm text-muted-foreground">Edit anything, then approve. Approved questions are saved permanently.</p>
            </div>
            <Badge variant="outline">{pending} to review</Badge>
          </div>

          {drafts.length === 0 && (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              No drafts yet. Draft with Claude or write a question.
            </div>
          )}

          {drafts.map((draft, index) => (
            <DraftCard
              key={draft.key}
              index={index}
              draft={draft}
              onChange={(patch) => update(draft.key, patch)}
              onApprove={() => approve(draft)}
              onDiscard={() => setDrafts((list) => list.filter((d) => d.key !== draft.key))}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function DraftCard({
  index,
  draft,
  onChange,
  onApprove,
  onDiscard,
}: {
  index: number
  draft: DraftItem
  onChange: (patch: Partial<DraftItem>) => void
  onApprove: () => void
  onDiscard: () => void
}) {
  const problems = checkQuestion(draft)
  const locked = draft.state !== 'draft'
  const id = `draft-${draft.key}`

  return (
    <Card className={cn(draft.state === 'saved' && 'border-success/40')}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-base">Draft {index + 1}</CardTitle>
          <div className="flex gap-2">
            <Badge variant="outline">{draft.origin === 'claude' ? 'Claude draft' : 'Written by hand'}</Badge>
            {draft.state === 'saved' && (
              <Badge>
                <CheckCircle2 data-icon="inline-start" />
                Saved
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-topic`}>Topic</Label>
          <Input id={`${id}-topic`} value={draft.topic} disabled={locked} onChange={(e) => onChange({ topic: e.target.value })} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-prompt`}>Question</Label>
          <Textarea id={`${id}-prompt`} rows={3} value={draft.prompt} disabled={locked} onChange={(e) => onChange({ prompt: e.target.value })} />
        </div>
        <fieldset className="flex flex-col gap-2" disabled={locked}>
          <legend className="mb-2 text-sm font-medium">Options (select the correct one)</legend>
          {draft.options.map((option, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="radio"
                name={`${id}-correct`}
                aria-label={`Option ${String.fromCharCode(65 + i)} is correct`}
                checked={draft.correctOption === i}
                onChange={() => onChange({ correctOption: i })}
                className="size-4 shrink-0 accent-[var(--primary)]"
              />
              <span className="w-4 shrink-0 text-xs font-medium text-muted-foreground">{String.fromCharCode(65 + i)}</span>
              <Input
                aria-label={`Option ${String.fromCharCode(65 + i)}`}
                value={option}
                onChange={(e) =>
                  onChange({ options: draft.options.map((o, j) => (j === i ? e.target.value : o)) })
                }
              />
            </div>
          ))}
        </fieldset>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-explanation`}>Explanation</Label>
          <Textarea
            id={`${id}-explanation`}
            rows={3}
            value={draft.explanation}
            disabled={locked}
            onChange={(e) => onChange({ explanation: e.target.value })}
          />
        </div>
        {!locked && problems.length > 0 && (
          <ul className="list-disc rounded-md bg-warning/10 py-2 pl-8 pr-3 text-xs text-warning-foreground">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
      </CardContent>
      {draft.state !== 'saved' && (
        <CardFooter className="justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onDiscard} disabled={locked}>
            <Trash2 data-icon="inline-start" />
            Discard
          </Button>
          <Button size="sm" onClick={onApprove} disabled={locked || problems.length > 0}>
            {draft.state === 'saving' ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <Save data-icon="inline-start" />}
            Approve and save
          </Button>
        </CardFooter>
      )}
    </Card>
  )
}
