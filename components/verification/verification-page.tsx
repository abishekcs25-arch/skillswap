'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  Award,
  BadgeCheck,
  BookOpen,
  CalendarDays,
  CircleDashed,
  Info,
  RotateCcw,
  ShieldCheck,
  Star,
  Trophy,
} from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { PageHeader } from '@/components/shared/page-header'
import { SkillIcon } from '@/components/shared/skill-icon'
import { Rating } from '@/components/shared/rating'
import { VerifiedBadge } from '@/components/shared/status-badges'
import { loadAssessmentState, PASS_MARK } from '@/lib/data/assessments'
import type { AssessmentAttemptRecord, VerificationBadge } from '@/lib/data/domain'
import { getSkill } from '@/lib/data/skills'
import type { ProficiencyLevel, SkillId } from '@/lib/types'
import { cn } from '@/lib/utils'

interface GroupedSkillVerification {
  skillId: SkillId
  entries: {
    level: ProficiencyLevel
    score: number
    badgeCode: string
    earnedAt: string
  }[]
}

export function VerificationPage() {
  const [badges, setBadges] = useState<VerificationBadge[]>([])
  const [history, setHistory] = useState<AssessmentAttemptRecord[]>([])
  const [retakes, setRetakes] = useState<string[]>([])

  useEffect(() => {
    const state = loadAssessmentState()
    setBadges(state.badges)
    setHistory(state.history)
  }, [])

  const groupedSkills = useMemo<GroupedSkillVerification[]>(() => {
    const map = new Map<SkillId, GroupedSkillVerification>()
    for (const b of badges) {
      const existing = map.get(b.skillId)
      const entry = {
        level: b.level,
        score: b.score,
        badgeCode: b.badgeCode,
        earnedAt: b.earnedAt,
      }
      if (existing) {
        existing.entries.push(entry)
      } else {
        map.set(b.skillId, { skillId: b.skillId, entries: [entry] })
      }
    }
    return Array.from(map.values())
  }, [badges])

  const averageScore = useMemo(() => {
    if (history.length === 0) return 0
    const sum = history.reduce((acc, item) => acc + item.score, 0)
    return Math.round(sum / history.length)
  }, [history])

  const triggerRetake = (label: string) => {
    setRetakes((prev) => (prev.includes(label) ? prev : [...prev, label]))
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Verification"
        description="Earned skill badges, verification eligibility, and full assessment history."
        actions={
          <Button render={<a href="/assessments" />} nativeButton={false}>
            Take an assessment
            <ArrowRight data-icon="inline-end" />
          </Button>
        }
      />
      <Alert>
        <ShieldCheck />
        <AlertTitle>Verification badges require {PASS_MARK}%+</AlertTitle>
        <AlertDescription>
          Passing a skill assessment at {PASS_MARK}% or higher issues a level-specific verification badge and logs the attempt in your history.
        </AlertDescription>
      </Alert>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat icon={BadgeCheck} value={String(badges.length)} label="Verified badges" />
        <Stat icon={BookOpen} value={String(groupedSkills.length)} label="Verified skills" />
        <Stat icon={Trophy} value={`${averageScore}%`} label="Average score" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <Card>
          <CardHeader>
            <CardTitle>Earned verification badges</CardTitle>
            <CardDescription>Badges unlocked by meeting the {PASS_MARK}% passing threshold.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {groupedSkills.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                No badges earned yet. Score {PASS_MARK}% or higher on an assessment to unlock your first badge.
              </div>
            ) : (
              groupedSkills.map((group) => {
                const skillName = getSkill(group.skillId).name
                return (
                  <div key={group.skillId} className="rounded-lg border p-4">
                    <div className="flex items-center gap-3">
                      <SkillIcon skillId={group.skillId} />
                      <div className="min-w-0">
                        <p className="font-medium">{skillName}</p>
                        <p className="text-xs text-muted-foreground">
                          {group.entries.length} verified{' '}
                          {group.entries.length === 1 ? 'badge' : 'badges'}
                        </p>
                      </div>
                      <VerifiedBadge className="ml-auto hidden sm:flex" />
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {group.entries.map((entry) => (
                        <div
                          key={`${group.skillId}-${entry.level}`}
                          className="flex items-center gap-2 rounded-md bg-success/10 px-3 py-2 text-sm text-success"
                        >
                          <Award className="size-4" />
                          <span>{entry.level}</span>
                          <span className="text-xs font-medium">{entry.score}%</span>
                          <span className="hidden text-[11px] opacity-80 sm:inline">
                            · {entry.badgeCode}
                          </span>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => triggerRetake(skillName)}
                        className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground hover:bg-muted"
                      >
                        <RotateCcw className="mr-1 inline size-3" />
                        Retake
                      </button>
                    </div>
                    {retakes.includes(skillName) && (
                      <p className="mt-3 text-xs text-primary">
                        Retake queued for {skillName}. Head to Assessments to start a new attempt.
                      </p>
                    )}
                  </div>
                )
              })
            )}
            <div className="rounded-lg border border-dashed p-4">
              <div className="flex items-center gap-3">
                <CircleDashed className="size-5 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">Unverified tiers remain open</p>
                  <p className="text-xs text-muted-foreground">
                    You can attempt any skill and level at any time to improve your score or earn additional badges.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Teaching reputation</CardTitle>
            <CardDescription>Built from completed learner exchanges, not tests.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="flex items-center gap-4">
              <span className="flex size-12 items-center justify-center rounded-full bg-warning/15 text-warning">
                <Star className="size-6 fill-warning" />
              </span>
              <div>
                <p className="text-2xl font-semibold">4.7</p>
                <Rating value={4.7} reviewCount={18} />
              </div>
            </div>
            <Separator />
            <div className="flex flex-col gap-3">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Completed sessions</span>
                <span className="font-medium">24</span>
              </div>
              <Progress value={68} aria-label="Session progress" />
              <p className="text-xs text-muted-foreground">
                Your next milestone is 30 completed sessions.
              </p>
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
          <CardDescription>
            Every attempt, including retakes, scores against the {PASS_MARK}% threshold, and earned badges.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col">
            {history.map((record, index) => (
              <div
                key={record.id}
                className={cn(
                  'flex flex-wrap items-center gap-3 py-4',
                  index > 0 && 'border-t'
                )}
              >
                <SkillIcon skillId={record.skillId} size="sm" />
                <div className="min-w-32 flex-1">
                  <p className="text-sm font-medium">
                    {getSkill(record.skillId).name} · {record.level}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {record.mode === 'mcq' ? 'Knowledge check' : 'Practical challenge'} ·{' '}
                    {record.date}
                  </p>
                </div>
                <span className="text-sm font-semibold">{record.score}%</span>
                <Badge variant={record.passed ? 'default' : 'secondary'}>
                  {record.passed ? 'Passed' : 'Below 70%'}
                </Badge>
                <CalendarDays className="hidden size-4 text-muted-foreground sm:block" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function Stat({
  icon: Icon,
  value,
  label,
}: {
  icon: typeof BadgeCheck
  value: string
  label: string
}) {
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