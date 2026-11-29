'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeftRight, CalendarDays, ChevronDown, ChevronUp, MessageCircle, Send, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { PageHeader } from '@/components/shared/page-header'
import { Rating } from '@/components/shared/rating'
import { SkillIcon } from '@/components/shared/skill-icon'
import { LevelBadge, VerifiedBadge } from '@/components/shared/status-badges'
import { UserAvatar } from '@/components/shared/user-avatar'
import { findMatches, WEIGHTS, type Match } from '@/lib/data/matches'
import { findLiveExchange, MAX_EXCHANGE_MESSAGE, type SkillExchange } from '@/lib/data/exchanges'
import { getSkill } from '@/lib/data/skills'
import { actions, currentUser as getCurrentUser, otherMembers, useAppState } from '@/lib/data/store'
import type { SkillId, User } from '@/lib/types'
import { cn } from '@/lib/utils'

export function MatchingPage() {
  const { state, ready } = useAppState()
  // Recompute whenever the directory reloads (new members, edited skills, new reviews).
  const currentUser = useMemo(() => getCurrentUser(), [state])
  const matches = useMemo(() => findMatches(currentUser, otherMembers(state)), [currentUser, state])
  const [requesting, setRequesting] = useState<Match | null>(null)

  if (!ready) return <MatchingSkeleton />

  const exchangeFor = (match: Match) => findLiveExchange(state.exchanges, currentUser.id, match.partner.id, match.learnSkillId)
  const requested = matches.filter((match) => exchangeFor(match))
  const swapReady = matches.filter((match) => match.reciprocal)

  const renderList = (list: Match[], empty: string) => list.length === 0
    ? <EmptyState>{empty}</EmptyState>
    : <div className="grid gap-4">{list.map((match) => <MatchCard key={match.id} match={match} exchange={exchangeFor(match)} onRequest={() => setRequesting(match)} />)}</div>

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Find a learning partner" description="Students who can teach what you want to learn, ranked by level fit, a skill swap you can offer back, shared availability and trust." />

      <Tabs defaultValue="all">
        <TabsList>
          <TabsTrigger value="all">All matches ({matches.length})</TabsTrigger>
          <TabsTrigger value="swap">Skill swaps ({swapReady.length})</TabsTrigger>
          <TabsTrigger value="requested">Requested ({requested.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="all" className="mt-4">
          {renderList(matches, 'No matches yet. Add skills you want to learn on My skills and partners will appear here.')}
        </TabsContent>
        <TabsContent value="swap" className="mt-4">
          {renderList(swapReady, 'No two-way swaps right now. You can still send a one-way request from All matches.')}
        </TabsContent>
        <TabsContent value="requested" className="mt-4">
          {renderList(requested, 'You have not sent any exchange requests yet.')}
        </TabsContent>
      </Tabs>

      <RequestDialog
        key={requesting?.id ?? 'none'}
        match={requesting}
        currentUser={currentUser}
        onOpenChange={(open) => { if (!open) setRequesting(null) }}
      />
    </div>
  )
}

function MatchCard({ match, exchange, onRequest }: { match: Match; exchange: SkillExchange | undefined; onRequest: () => void }) {
  const [showWhy, setShowWhy] = useState(false)
  const { partner } = match
  const skill = getSkill(match.learnSkillId)
  const isVerified = match.partnerVerifiedLevel !== null

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <UserAvatar name={partner.name} src={`https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(partner.name)}`} className="size-12" />
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold text-foreground">{partner.name}</h2>
                <Rating value={partner.rating} reviewCount={partner.reviewCount} />
              </div>
              <p className="text-sm text-muted-foreground">{partner.headline}</p>
              <p className="text-xs text-muted-foreground">{partner.college} · {partner.city} · {partner.completedSessions} sessions taught</p>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
            <span className="text-2xl font-semibold tabular-nums text-foreground">{match.score}<span className="text-sm font-normal text-muted-foreground">%</span></span>
            <span className="text-xs text-muted-foreground">match</span>
          </div>
        </div>

        <Progress value={match.score} aria-label={`${match.score}% match`} />

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-lg border p-3">
            <SkillIcon skillId={match.learnSkillId} size="sm" />
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-xs text-muted-foreground">You learn · they teach</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-medium">{skill.name}</span>
                <LevelBadge level={match.partnerLevel} />
                {isVerified && <VerifiedBadge level={match.partnerVerifiedLevel ?? undefined} />}
              </div>
              <span className="text-xs text-muted-foreground">Your goal: {match.myCurrentLevel} → {match.myDesiredLevel}</span>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-lg border p-3">
            {match.reciprocal ? <SkillIcon skillId={match.reciprocal.skillId} size="sm" /> : <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"><ArrowLeftRight className="size-3.5" /></span>}
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-xs text-muted-foreground">You teach · in return</span>
              {match.reciprocal ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-medium">{getSkill(match.reciprocal.skillId).name}</span>
                  <LevelBadge level={match.reciprocal.myLevel} />
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">Nothing they are asking for</span>
              )}
              <span className="text-xs text-muted-foreground">{match.reciprocal ? `They want to reach ${match.reciprocal.theirDesiredLevel}` : 'One-way request'}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <CalendarDays className="size-3.5 text-muted-foreground" aria-hidden="true" />
          {match.sharedSlots.length > 0
            ? match.sharedSlots.map((slot) => <Badge key={`${slot.day}-${slot.time}`} variant="secondary">{slot.day} {slot.time.toLowerCase()}</Badge>)
            : <span className="text-muted-foreground">No shared weekly slots. You would agree a time by message.</span>}
        </div>

        {showWhy && (
          <div className="flex flex-col gap-3 rounded-lg bg-muted/40 p-4">
            <ul className="flex list-disc flex-col gap-1 pl-4 text-sm text-muted-foreground">
              {match.reasons.map((reason) => <li key={reason}>{reason}</li>)}
            </ul>
            <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <ScorePart label="Learning fit" value={match.breakdown.learning} max={WEIGHTS.learning} />
              <ScorePart label="Skill swap" value={match.breakdown.reciprocity} max={WEIGHTS.reciprocity} />
              <ScorePart label="Availability" value={match.breakdown.availability} max={WEIGHTS.availability} />
              <ScorePart label="Trust" value={match.breakdown.trust} max={WEIGHTS.trust} />
            </dl>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={() => setShowWhy((current) => !current)} aria-expanded={showWhy}>
            {showWhy ? <ChevronUp data-icon="inline-start" /> : <ChevronDown data-icon="inline-start" />}
            Why this match
          </Button>
          <MatchActions match={match} exchange={exchange} onRequest={onRequest} />
        </div>
      </CardContent>
    </Card>
  )
}

function ScorePart({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums text-foreground">{Math.round(value)} / {max}</dd>
    </div>
  )
}

function MatchActions({ match, exchange, onRequest }: { match: Match; exchange: SkillExchange | undefined; onRequest: () => void }) {
  if (!exchange) {
    return <Button onClick={onRequest}><Send data-icon="inline-start" />Request exchange</Button>
  }

  if (exchange.status === 'accepted') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Badge className="bg-success text-success-foreground">Accepted</Badge>
        <Button variant="outline" render={<Link href={`/messages?with=${match.partner.id}`} />} nativeButton={false}><MessageCircle data-icon="inline-start" />Message</Button>
        <Button render={<Link href={`/schedule?exchange=${exchange.id}`} />} nativeButton={false}><CalendarDays data-icon="inline-start" />Book session</Button>
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="secondary">Request sent</Badge>
      <Button
        variant="outline"
        onClick={() => {
          const result = actions.cancelExchange(exchange.id)
          if (result.ok) toast.success('Request withdrawn', { description: `You can send ${match.partner.name} a new one any time.` })
          else toast.error(result.error)
        }}
      >
        Withdraw
      </Button>
    </div>
  )
}

function RequestDialog({ match, currentUser, onOpenChange }: { match: Match | null; currentUser: User; onOpenChange: (open: boolean) => void }) {
  const defaultOffer: SkillId | null = match?.reciprocal?.skillId ?? null
  const [offerSkillId, setOfferSkillId] = useState<SkillId | null>(defaultOffer)
  const [message, setMessage] = useState(match
    ? `Hi ${match.partner.name.split(' ')[0]}! I would love to learn ${getSkill(match.learnSkillId).name} from you${defaultOffer ? ` and can help with ${getSkill(defaultOffer).name} in return.` : '.'}`
    : '')

  if (!match) return null
  const offered = offerSkillId ? currentUser.teaches.find((item) => item.skillId === offerSkillId) : undefined
  const skillName = getSkill(match.learnSkillId).name

  function submit() {
    if (!match) return
    const result = actions.sendRequest({
      respondentId: match.partner.id,
      learnSkillId: match.learnSkillId,
      learnLevel: match.partnerLevel,
      offerSkillId: offered ? offered.skillId : null,
      offerLevel: offered ? offered.selfDeclaredLevel : null,
      message,
    })
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Request sent', { description: `${match.partner.name} will see it in Exchanges.` })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Request {skillName} from {match.partner.name}</DialogTitle>
          <DialogDescription>Offer a skill in return, or ask for a one-way session.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label>What you can teach in return</Label>
            <div className="flex flex-wrap gap-2">
              {currentUser.teaches.map((item) => {
                const selected = offerSkillId === item.skillId
                return (
                  <Button key={item.skillId} type="button" size="sm" variant={selected ? 'secondary' : 'outline'} aria-pressed={selected} onClick={() => setOfferSkillId(item.skillId)}>
                    {getSkill(item.skillId).name} · {item.selfDeclaredLevel}
                  </Button>
                )
              })}
              <Button type="button" size="sm" variant={offerSkillId === null ? 'secondary' : 'outline'} aria-pressed={offerSkillId === null} onClick={() => setOfferSkillId(null)}>
                Nothing (one-way)
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="request-message">Message</Label>
            <Textarea id="request-message" value={message} onChange={(event) => setMessage(event.target.value)} rows={4} maxLength={MAX_EXCHANGE_MESSAGE} />
            <span className="self-end text-xs text-muted-foreground">{message.length} / {MAX_EXCHANGE_MESSAGE}</span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={message.trim().length === 0}><Send data-icon="inline-start" />Send request</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <Card className="border-dashed">
      <CardContent className={cn('flex flex-col items-center gap-2 p-8 text-center text-sm text-muted-foreground')}>
        <Sparkles className="size-6 opacity-50" aria-hidden="true" />
        <p>{children}</p>
      </CardContent>
    </Card>
  )
}

function MatchingSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <PageHeader title="Find a learning partner" description="Finding people who can teach what you want to learn..." />
      <Skeleton className="h-8 w-80" />
      <Skeleton className="h-64 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  )
}
