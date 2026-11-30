'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowLeftRight, CalendarDays, Check, CheckCircle, Clock, MessageCircle, Star, Trash2, X, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHeader } from '@/components/shared/page-header'
import { UserAvatar } from '@/components/shared/user-avatar'
import { exchangeTerms, exchangesForUser, otherPartyId, type SkillExchange } from '@/lib/data/exchanges'
import { SESSION_MODE_LABEL, parseLocal, type Session } from '@/lib/data/schedule'
import { getSkill } from '@/lib/data/skills'
import { actions, currentUserId, getUser, useAppState } from '@/lib/data/store'
import { ReviewDialog } from '@/components/reviews/review-dialog'
import { Rating } from '@/components/shared/rating'
import type { ReviewRow } from '@/lib/data/directory'
import { formatShortDate, formatWhen } from '@/lib/format'
import { useNow } from '@/hooks/use-now'

// The signed-in member; the store only renders these pages once it has loaded.
const me = () => currentUserId()

export function ExchangesPage() {
  const { state, ready } = useAppState()
  const now = useNow()
  const [details, setDetails] = useState<SkillExchange | null>(null)
  const [ending, setEnding] = useState<SkillExchange | null>(null)
  const [reviewing, setReviewing] = useState<SkillExchange | null>(null)
  const [activeTab, setActiveTab] = useState('received')
  if (!ready) return <ExchangesSkeleton />

  const mine = exchangesForUser(state.exchanges, me()).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const received = mine.filter((e) => e.status === 'pending' && e.respondentId === me())
  const sent = mine.filter((e) => e.status === 'pending' && e.initiatorId === me())
  const active = mine.filter((e) => e.status === 'accepted')
  const completed = mine.filter((e) => e.status === 'completed')
  const history = mine.filter((e) => e.status === 'rejected' || e.status === 'cancelled')

  const upcomingFor = (exchangeId: string) => state.sessions
    .filter((s) => s.exchangeId === exchangeId && s.status === 'scheduled' && parseLocal(s.startsAt) > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))

  const card = (exchange: SkillExchange) => (
    <ExchangeCard
      key={exchange.id}
      exchange={exchange}
      upcoming={upcomingFor(exchange.id)}
      now={now}
      onDetails={() => setDetails(exchange)}
      onEnd={() => setEnding(exchange)}
      myReview={state.reviews.find((review) => review.exchange_request_id === exchange.id && review.reviewer_id === me())}
      reviewsAvailable={state.reviewsAvailable}
      onReview={() => setReviewing(exchange)}
    />
  )

  const list = (items: SkillExchange[], empty: string) => items.length === 0
    ? <Card className="border-dashed"><CardContent className="p-8 text-center text-sm text-muted-foreground">{empty}</CardContent></Card>
    : <div className="grid gap-4">{items.map(card)}</div>

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Exchanges"
        description="Requests you have received and sent, and the exchanges you are working on."
        actions={<Button render={<Link href="/matches" />} nativeButton={false}>Find partners</Button>}
      />

    <Tabs value={received.length > 0 ? activeTab : 'active'}
      onValueChange={setActiveTab}>
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="received">Received{received.length > 0 && <Badge className="ml-1.5 h-4 min-w-4 px-1">{received.length}</Badge>}</TabsTrigger>
          <TabsTrigger value="sent">Sent ({sent.length})</TabsTrigger>
          <TabsTrigger value="active">Active ({active.length})</TabsTrigger>
          <TabsTrigger value="completed">Completed ({completed.length})</TabsTrigger>
          <TabsTrigger value="history">History ({history.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="received" className="mt-4">{list(received, 'No pending requests. When someone asks to learn from you, it shows up here.')}</TabsContent>
        <TabsContent value="sent" className="mt-4">{list(sent, 'You have no requests waiting for a reply. Find a partner to send one.')}</TabsContent>
        <TabsContent value="active" className="mt-4">{list(active, 'No active exchanges yet. Once a request is accepted you can message and book sessions.')}</TabsContent>
        <TabsContent value="completed" className="mt-4">{list(completed, 'Finished exchanges will appear here.')}</TabsContent>
        <TabsContent value="history" className="mt-4">{list(history, 'Declined and cancelled requests will appear here.')}</TabsContent>
      </Tabs>

      <DetailsDialog exchange={details} sessions={details ? state.sessions.filter((s) => s.exchangeId === details.id) : []} now={now} onClose={() => setDetails(null)} />
      <EndDialog exchange={ending} onClose={() => setEnding(null)} />
      {reviewing && (
        <ReviewDialog
          exchangeId={reviewing.id}
          partnerName={getUser(otherPartyId(reviewing, me()))?.name ?? 'your partner'}
          existing={state.reviews.find((review) => review.exchange_request_id === reviewing.id && review.reviewer_id === me())}
          onClose={() => setReviewing(null)}
        />
      )}
    </div>
  )
}

const STATUS_STYLE: Record<SkillExchange['status'], { label: string; className: string }> = {
  pending: { label: 'Pending', className: 'bg-warning/15 text-warning-foreground' },
  accepted: { label: 'Active', className: 'bg-success text-success-foreground' },
  completed: { label: 'Completed', className: 'bg-secondary text-secondary-foreground' },
  rejected: { label: 'Declined', className: 'bg-destructive/10 text-destructive' },
  cancelled: { label: 'Cancelled', className: 'bg-muted text-muted-foreground' },
}

function notify(result: { ok: true } | { ok: false; error: string }, success: string, description?: string) {
  if (result.ok) toast.success(success, description ? { description } : undefined)
  else toast.error(result.error)
}

function ExchangeCard({ exchange, upcoming, now, onDetails, onEnd, myReview, reviewsAvailable, onReview }: { exchange: SkillExchange; upcoming: Session[]; now: Date; onDetails: () => void; onEnd: () => void; myReview?: ReviewRow; reviewsAvailable: boolean; onReview: () => void }) {
  const partner = getUser(otherPartyId(exchange, me()))
  const name = partner?.name ?? 'Unknown student'
  const terms = exchangeTerms(exchange, me())
  const incoming = exchange.status === 'pending' && exchange.respondentId === me()
  const outgoing = exchange.status === 'pending' && exchange.initiatorId === me()
  const status = STATUS_STYLE[exchange.status]
  const dimmed = exchange.status === 'rejected' || exchange.status === 'cancelled'

  return (
    <Card className={dimmed ? 'opacity-80' : undefined}>
      <CardContent className="flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <UserAvatar name={name} src={`https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(name)}`} className="size-11" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <h2 className="font-semibold text-foreground">{name}</h2>
              <p className="text-sm text-muted-foreground">
                {incoming ? 'Wants to learn from you' : outgoing ? 'You asked to learn from them' : partner?.headline}
              </p>
            </div>
          </div>
          <Badge className={status.className}>{status.label}</Badge>
        </div>

        <div className="grid gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
          <TermBox label="You learn" term={terms.learning} empty="Nothing in return" />
          <ArrowLeftRight className="hidden size-4 text-muted-foreground sm:block" aria-hidden="true" />
          <TermBox label="You teach" term={terms.teaching} empty="Nothing in return" />
        </div>

        {exchange.message && <p className="rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">&ldquo;{exchange.message}&rdquo;</p>}
        {exchange.responseMessage && <p className="rounded-lg border p-3 text-sm text-muted-foreground"><span className="font-medium text-foreground">Reply: </span>{exchange.responseMessage}</p>}

        {exchange.status === 'accepted' && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Clock className="size-4" aria-hidden="true" />
            {upcoming.length > 0 ? `Next session ${formatWhen(parseLocal(upcoming[0].startsAt), now)}` : 'No session booked yet'}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={onDetails}>Details</Button>
          <div className="flex flex-wrap items-center gap-2">
            {incoming && <>
              <Button variant="outline" onClick={() => notify(actions.rejectRequest(exchange.id), 'Request declined')}><X data-icon="inline-start" />Decline</Button>
              <Button onClick={() => notify(actions.acceptRequest(exchange.id), 'Request accepted', `You can now message ${name} and book a session.`)}><Check data-icon="inline-start" />Accept</Button>
            </>}
            {outgoing && <Button variant="outline" onClick={() => notify(actions.cancelExchange(exchange.id), 'Request withdrawn')}><Trash2 data-icon="inline-start" />Withdraw</Button>}
            {exchange.status === 'accepted' && <>
              <Button variant="ghost" onClick={onEnd}>End exchange</Button>
              <Button variant="outline" onClick={() => notify(actions.completeExchange(exchange.id), 'Exchange completed', 'Nice work. It has moved to Completed.')}><CheckCircle data-icon="inline-start" />Mark complete</Button>
              <Button variant="outline" render={<Link href={`/messages?with=${partner?.id ?? ''}`} />} nativeButton={false}><MessageCircle data-icon="inline-start" />Message</Button>
              <Button render={<Link href={`/schedule?exchange=${exchange.id}`} />} nativeButton={false}><CalendarDays data-icon="inline-start" />Book session</Button>
            </>}
            {exchange.status === 'completed' && partner && <>
              <Button variant="outline" render={<Link href={`/messages?with=${partner.id}`} />} nativeButton={false}><MessageCircle data-icon="inline-start" />Message</Button>
              {reviewsAvailable && (myReview
                ? <Button variant="ghost" onClick={onReview}><Rating value={myReview.rating} /><span className="ml-1">Edit review</span></Button>
                : <Button className="shadow-hard-sm" onClick={onReview}><Star data-icon="inline-start" />Rate {partner.name.split(' ')[0]}</Button>)}
            </>}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function TermBox({ label, term, empty }: { label: string; term: { skillId: SkillExchange['learnSkillId']; level: SkillExchange['learnLevel'] } | null; empty: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg border p-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      {term
        ? <span className="text-sm font-medium text-foreground">{getSkill(term.skillId).name} <span className="font-normal text-muted-foreground">· {term.level}</span></span>
        : <span className="text-sm text-muted-foreground">{empty}</span>}
    </div>
  )
}

function DetailsDialog({ exchange, sessions, now, onClose }: { exchange: SkillExchange | null; sessions: Session[]; now: Date; onClose: () => void }) {
  if (!exchange) return null
  const partner = getUser(otherPartyId(exchange, me()))
  const terms = exchangeTerms(exchange, me())
  const stamp = (iso?: string) => (iso ? formatShortDate(new Date(iso)) : null)
  const timeline = [
    { label: 'Requested', date: stamp(exchange.createdAt) },
    { label: exchange.status === 'rejected' ? 'Declined' : 'Responded', date: stamp(exchange.respondedAt) },
    { label: 'Cancelled', date: stamp(exchange.cancelledAt) },
    { label: 'Completed', date: stamp(exchange.completedAt) },
  ].filter((item) => item.date)

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Exchange with {partner?.name ?? 'a student'}</DialogTitle>
          <DialogDescription>
            {terms.learning ? `You learn ${getSkill(terms.learning.skillId).name}` : 'You learn nothing'}
            {' · '}
            {terms.teaching ? `You teach ${getSkill(terms.teaching.skillId).name}` : 'You teach nothing'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 text-sm">
          <ol className="flex flex-col gap-1.5">
            {timeline.map((item) => <li key={item.label} className="flex justify-between gap-4"><span className="text-muted-foreground">{item.label}</span><span className="font-medium">{item.date}</span></li>)}
          </ol>
          <div className="flex flex-col gap-2">
            <h3 className="font-medium">Sessions ({sessions.length})</h3>
            {sessions.length === 0
              ? <p className="text-muted-foreground">No sessions booked.</p>
              : <ul className="flex flex-col gap-1.5">
                {[...sessions].sort((a, b) => a.startsAt.localeCompare(b.startsAt)).map((session) => (
                  <li key={session.id} className="flex items-center justify-between gap-3 rounded-lg border p-2.5">
                    <span className="flex min-w-0 flex-col"><span className="truncate font-medium">{session.title}</span><span className="text-xs text-muted-foreground">{formatWhen(parseLocal(session.startsAt), now)} · {session.durationMinutes} min · {SESSION_MODE_LABEL[session.mode]}</span></span>
                    <Badge variant="outline">{session.status}</Badge>
                  </li>
                ))}
              </ul>}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          {exchange.status === 'accepted' && <Button render={<Link href={`/schedule?exchange=${exchange.id}`} />} nativeButton={false}>Book session</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function EndDialog({ exchange, onClose }: { exchange: SkillExchange | null; onClose: () => void }) {
  if (!exchange) return null
  const name = getUser(otherPartyId(exchange, me()))?.name ?? 'this student'
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle><XCircle className="mr-1.5 inline size-4 text-destructive" aria-hidden="true" />End exchange with {name}?</DialogTitle>
          <DialogDescription>Any upcoming sessions for this exchange will be cancelled. If you finished what you set out to do, mark it complete instead.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Keep exchange</Button>
          <Button variant="destructive" onClick={() => { notify(actions.cancelExchange(exchange.id), 'Exchange ended', 'Upcoming sessions were cancelled.'); onClose() }}>End exchange</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ExchangesSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <PageHeader title="Exchanges" description="Loading your requests and exchanges..." />
      <Skeleton className="h-8 w-96" />
      <Skeleton className="h-48 w-full" />
    </div>
  )
}
