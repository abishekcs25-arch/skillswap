'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Award,
  BadgeCheck,
  BookOpen,
  CircleDashed,
  Info,
  ShieldCheck,
  Star,
  Trophy,
} from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { PageHeader } from '@/components/shared/page-header'
import { SkillIcon } from '@/components/shared/skill-icon'
import { Rating } from '@/components/shared/rating'
import { VerifiedBadge } from '@/components/shared/status-badges'
import { LEVELS, MCQ_PASS_MARK } from '@/lib/assessments/config'
import type { VerificationRecord } from '@/lib/assessments/types'
import { getSkill } from '@/lib/data/skills'
import { currentUser, useAppState } from '@/lib/data/store'
import type { SkillId } from '@/lib/types'
import { cn } from '@/lib/utils'

function formatDate(iso: string) {
  return iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' }) : ''
}

export function VerificationPage() {
  const [record, setRecord] = useState<VerificationRecord | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { ready } = useAppState()
  const me = ready ? currentUser() : null

  useEffect(() => {
    let cancelled = false
    fetch('/api/verification', { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Unable to load your verification record.')
        if (!cancelled) setRecord(data as VerificationRecord)
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Unable to load your verification record.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const badges = record?.badges ?? []
  const history = record?.history ?? []

  const grouped = useMemo(() => {
    const map = new Map<SkillId, typeof badges>()
    for (const b of badges) map.set(b.skillId, [...(map.get(b.skillId) ?? []), b])
    for (const list of map.values()) list.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
    return Array.from(map.entries())
  }, [badges])

  const averageScore = history.length
    ? Math.round(history.reduce((sum, item) => sum + item.score, 0) / history.length)
    : null

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Verification"
        description="Your earned skill badges and every assessment attempt."
        actions={
          <Button render={<a href="/assessments" />} nativeButton={false}>
            Take an assessment
            <ArrowRight data-icon="inline-end" />
          </Button>
        }
      />

      <Alert>
        <ShieldCheck />
        <AlertTitle>Badges come only from server-graded assessments</AlertTitle>
        <AlertDescription>
          Pass a knowledge check with {MCQ_PASS_MARK}% or more, or pass every hidden test in a practical challenge,
          to earn a badge for that skill and level.
        </AlertDescription>
      </Alert>

      {error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertTitle>Could not load your record</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat icon={BadgeCheck} value={record ? String(badges.length) : '—'} label="Verified badges" />
        <Stat icon={BookOpen} value={record ? String(grouped.length) : '—'} label="Verified skills" />
        <Stat icon={Trophy} value={averageScore === null ? '—' : `${averageScore}%`} label="Average score" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <Card>
          <CardHeader>
            <CardTitle>Earned badges</CardTitle>
            <CardDescription>One badge per skill and level you have passed.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {!record && !error ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : grouped.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                No badges yet. Pass an assessment to earn your first one.
              </div>
            ) : (
              grouped.map(([skillId, entries]) => (
                <div key={skillId} className="rounded-lg border p-4">
                  <div className="flex items-center gap-3">
                    <SkillIcon skillId={skillId} />
                    <div className="min-w-0">
                      <p className="font-medium">{getSkill(skillId).name}</p>
                      <p className="text-xs text-muted-foreground">
                        {entries.length} {entries.length === 1 ? 'badge' : 'badges'}
                      </p>
                    </div>
                    <VerifiedBadge className="ml-auto hidden sm:flex" />
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {entries.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-wrap items-center gap-2 rounded-md bg-success/10 px-3 py-2 text-sm text-success"
                        title={`Earned ${formatDate(entry.earnedAt)}`}
                      >
                        <Award className="size-4" />
                        <span>{entry.level}</span>
                        {entry.score !== null && <span className="text-xs font-medium">{entry.score}%</span>}
                        <span className="text-[11px] opacity-80">{entry.badgeCode}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
            <div className="rounded-lg border border-dashed p-4">
              <div className="flex items-center gap-3">
                <CircleDashed className="size-5 shrink-0 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">Other levels stay open</p>
                  <p className="text-xs text-muted-foreground">
                    Take any skill and level from the Assessments page to earn more badges.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Teaching reputation</CardTitle>
            <CardDescription>Built from completed exchanges and learner reviews, not tests.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="flex items-center gap-4">
              <span className="flex size-12 items-center justify-center rounded-full bg-warning/15 text-warning">
                <Star className="size-6 fill-warning" />
              </span>
              <div>
                <p className="text-2xl font-semibold">{me && me.reviewCount ? me.rating.toFixed(1) : '—'}</p>
                {me && me.reviewCount ? (
                  <Rating value={me.rating} reviewCount={me.reviewCount} />
                ) : (
                  <p className="text-xs text-muted-foreground">No reviews yet</p>
                )}
              </div>
            </div>
            <Separator />
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Completed sessions</span>
              <span className="font-medium">{me ? me.completedSessions : '—'}</span>
            </div>
            <div className="flex gap-2 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
              <Info className="size-4 shrink-0" />
              Learner ratings measure teaching experience. They never replace knowledge verification.
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Assessment history</CardTitle>
          <CardDescription>Every submitted attempt, newest first.</CardDescription>
        </CardHeader>
        <CardContent>
          {record && history.length === 0 ? (
            <p className="text-sm text-muted-foreground">No attempts yet.</p>
          ) : (
            <div className="flex flex-col">
              {history.map((item, index) => (
                <div key={item.id} className={cn('flex flex-wrap items-center gap-3 py-4', index > 0 && 'border-t')}>
                  <SkillIcon skillId={item.skillId} size="sm" />
                  <div className="min-w-32 flex-1">
                    <p className="text-sm font-medium">
                      {getSkill(item.skillId).name} · {item.level}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.mode === 'mcq'
                        ? `Knowledge check · ${item.correctCount}/${item.totalCount} correct`
                        : `Practical challenge · ${item.correctCount}/${item.totalCount} tests`}{' '}
                      · {formatDate(item.completedAt)}
                    </p>
                  </div>
                  <span className="text-sm font-semibold">{item.score}%</span>
                  <Badge variant={item.passed ? 'default' : 'secondary'}>{item.passed ? 'Passed' : 'Not passed'}</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function Stat({ icon: Icon, value, label }: { icon: typeof BadgeCheck; value: string; label: string }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-lg bg-secondary text-primary">
          <Icon className="size-5" />
        </span>
        <div>
          <p className="text-xl font-semibold">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}
