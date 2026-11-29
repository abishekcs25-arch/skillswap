'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import {
  ArrowLeftRight, ArrowRight, BadgeCheck, CalendarDays, Clock3, Inbox, MessageSquare, Plus, Sparkles, Star, UsersRound,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Rating } from '@/components/shared/rating'
import { SkillIcon } from '@/components/shared/skill-icon'
import { UserAvatar } from '@/components/shared/user-avatar'
import { exchangesForUser, otherPartyId } from '@/lib/data/exchanges'
import { findMatches } from '@/lib/data/matches'
import { buildConversations } from '@/lib/data/messages'
import { parseLocal, SESSION_MODE_LABEL } from '@/lib/data/schedule'
import { getSkill } from '@/lib/data/skills'
import { currentUser, getUser, otherMembers, useAppState } from '@/lib/data/store'
import { formatWhen, getFirstName } from '@/lib/format'
import { useNow } from '@/hooks/use-now'
import { cn } from '@/lib/utils'

function greeting(now: Date): string {
  const hour = now.getHours()
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

/** A bento tile: calm card surface, mono eyebrow label, optional link in the corner. */
function Tile({ label, href, linkLabel, className, children }: { label: string; href?: string; linkLabel?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn('flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-5 rise-in', className)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="eyebrow font-mono">{label}</h2>
        {href && (
          <Link href={href} className="inline-flex items-center gap-1 rounded-md text-xs font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
            {linkLabel ?? 'View all'}<ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>
      {children}
    </section>
  )
}

function BigNumber({ value, caption }: { value: string | number; caption: string }) {
  return (
    <div className="mt-auto">
      <p className="font-display text-5xl font-semibold tracking-tight tabular-nums">{value}</p>
      <p className="mt-1 text-sm text-muted-foreground">{caption}</p>
    </div>
  )
}

export function DashboardOverview() {
  const { state, ready } = useAppState()
  const now = useNow()

  const data = useMemo(() => {
    if (!ready) return null
    const me = currentUser()
    const mine = exchangesForUser(state.exchanges, me.id)
    const received = mine.filter((e) => e.status === 'pending' && e.respondentId === me.id)
    const active = mine.filter((e) => e.status === 'accepted')
    const completedExchanges = mine.filter((e) => e.status === 'completed')
    const mySessions = state.sessions.filter((s) => s.teacherId === me.id || s.learnerId === me.id)
    const upcoming = mySessions
      .filter((s) => s.status === 'scheduled' && parseLocal(s.startsAt) > now)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    const completedSessions = mySessions.filter((s) => s.status === 'completed').length
    const conversations = buildConversations(state.messages, state.exchanges, me.id, state.lastRead)
    const unread = conversations.reduce((sum, c) => sum + c.unread, 0)
    const matches = findMatches(me, otherMembers(state)).slice(0, 3)
    const verified = me.teaches.filter((t) => t.verifiedLevels.length > 0)
    const toReview = state.reviewsAvailable
      ? completedExchanges.filter((e) => !state.reviews.some((r) => r.exchange_request_id === e.id && r.reviewer_id === me.id))
      : []
    return { me, received, active, completedExchanges, upcoming, completedSessions, conversations, unread, matches, verified, toReview }
  }, [ready, state, now])

  if (!data) return <DashboardSkeleton />
  const { me, received, active, upcoming, completedSessions, conversations, unread, matches, verified, toReview } = data
  const next = upcoming[0]
  const nextPartner = next ? getUser(next.teacherId === me.id ? next.learnerId : next.teacherId) : undefined
  const teach = me.teaches[0]
  const learn = me.learns[0]
  const profileIncomplete = me.teaches.length === 0 && me.learns.length === 0

  return (
    <div className="flex flex-col gap-6">
      {/* Hero: Iventions-style colour block with the swap as the headline. */}
      <section className="relative overflow-hidden rounded-3xl bg-lavender p-6 text-lavender-foreground md:p-8 rise-in">
        <div aria-hidden="true" className="absolute -top-24 -right-16 size-72 rotate-12 rounded-[3rem] bg-sand/70" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="flex max-w-2xl flex-col gap-3">
            <p className="eyebrow !text-lavender-foreground/70">{greeting(now)}, {getFirstName(me.name)}</p>
            <h1 className="font-display text-3xl leading-[1.05] font-semibold text-balance md:text-5xl">
              {teach && learn
                ? <>Teach {getSkill(teach.skillId).name}. Learn {getSkill(learn.skillId).name}.</>
                : profileIncomplete ? 'Add your skills to start swapping.' : 'Your swaps, all in one place.'}
            </h1>
            <p className="text-sm text-lavender-foreground/80 md:text-base">
              {received.length > 0
                ? `${received.length} ${received.length === 1 ? 'person wants' : 'people want'} to learn from you.`
                : next ? `Next session ${formatWhen(parseLocal(next.startsAt), now)}.` : 'Find a partner whose skills fit yours.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" className="border-2 border-ink bg-lime text-lime-foreground shadow-hard hover:bg-lime/90" render={<Link href={profileIncomplete ? '/my-skills' : '/matches'} />} nativeButton={false}>
              {profileIncomplete ? <><Plus data-icon="inline-start" />Add skills</> : <><Sparkles data-icon="inline-start" />Find a partner</>}
            </Button>
            <Button size="lg" variant="ghost" className="text-lavender-foreground hover:bg-lavender-foreground/10" render={<Link href="/explore" />} nativeButton={false}>Explore</Button>
          </div>
        </div>
      </section>

      {/* Bento grid */}
      <div className="grid auto-rows-[minmax(0,auto)] grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Next session" href="/schedule" linkLabel="Schedule" className="sm:col-span-2 lg:row-span-2">
          {next ? (
            <div className="flex flex-1 flex-col gap-5">
              <div className="flex items-center gap-3">
                <SkillIcon skillId={next.skillId} />
                <div className="min-w-0">
                  <p className="truncate font-display text-2xl font-semibold">{next.title || getSkill(next.skillId).name}</p>
                  <p className="text-sm text-muted-foreground">{next.teacherId === me.id ? 'You teach' : 'You learn'} · {SESSION_MODE_LABEL[next.mode]} · {next.durationMinutes} min</p>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-secondary p-4 text-secondary-foreground">
                <Clock3 className="size-5 shrink-0" aria-hidden="true" />
                <span className="font-display text-xl font-semibold">{formatWhen(parseLocal(next.startsAt), now)}</span>
              </div>
              {nextPartner && (
                <div className="flex items-center gap-3">
                  <UserAvatar name={nextPartner.name} className="size-9" />
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{nextPartner.name}</p><p className="truncate text-xs text-muted-foreground">{nextPartner.headline}</p></div>
                  <Button variant="outline" size="sm" render={<Link href={`/messages?with=${nextPartner.id}`} />} nativeButton={false}><MessageSquare data-icon="inline-start" />Message</Button>
                </div>
              )}
              {upcoming.length > 1 && <p className="mt-auto text-xs text-muted-foreground">+{upcoming.length - 1} more booked</p>}
            </div>
          ) : (
            <EmptyTile icon={CalendarDays} text={active.length ? 'No session booked yet. Pick a time with your partner.' : 'Once a request is accepted you can book sessions here.'} href={active.length ? '/schedule' : '/matches'} cta={active.length ? 'Book a session' : 'Find a partner'} />
          )}
        </Tile>

        <Tile label="Requests" href="/exchanges" linkLabel="Open">
          <BigNumber value={received.length} caption={received.length === 1 ? 'waiting for your reply' : 'waiting for your reply'} />
          {received[0] && <p className="truncate text-xs text-muted-foreground">Latest from {getUser(received[0].initiatorId)?.name ?? 'a student'}</p>}
        </Tile>

        <Tile label="Messages" href="/messages" linkLabel="Inbox">
          <BigNumber value={unread} caption={unread === 1 ? 'unread message' : 'unread messages'} />
          <p className="truncate text-xs text-muted-foreground">{conversations.length} {conversations.length === 1 ? 'conversation' : 'conversations'}</p>
        </Tile>

        <Tile label="Active swaps" href="/exchanges">
          <BigNumber value={active.length} caption={`${completedSessions} ${completedSessions === 1 ? 'session' : 'sessions'} completed`} />
        </Tile>

        <Tile label="Your rating">
          <BigNumber value={me.reviewCount ? me.rating.toFixed(1) : '—'} caption={me.reviewCount ? `from ${me.reviewCount} ${me.reviewCount === 1 ? 'review' : 'reviews'}` : 'No reviews yet'} />
          {toReview.length > 0 && (
            <Link href="/exchanges" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"><Star className="size-3.5" aria-hidden="true" />Rate {toReview.length} past {toReview.length === 1 ? 'partner' : 'partners'}</Link>
          )}
        </Tile>

        <Tile label="Top matches" href="/matches" linkLabel="All matches" className="sm:col-span-2">
          {matches.length === 0 ? (
            <EmptyTile icon={UsersRound} text={me.learns.length ? 'No one teaches your learning skills yet. Check back as more students join.' : 'Add a skill you want to learn to see matches.'} href={me.learns.length ? '/explore' : '/my-skills'} cta={me.learns.length ? 'Explore members' : 'Add a learning goal'} />
          ) : (
            <ul className="flex flex-col divide-y">
              {matches.map((match) => (
                <li key={match.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <UserAvatar name={match.partner.name} className="size-9" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{match.partner.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      Teaches {getSkill(match.learnSkillId).name}{match.reciprocal ? ` · wants ${getSkill(match.reciprocal.skillId).name}` : ''}
                    </p>
                  </div>
                  <Rating value={match.partner.rating} reviewCount={match.partner.reviewCount} className="hidden sm:inline-flex" />
                  <Badge className="bg-secondary text-secondary-foreground tabular-nums">{match.score}%</Badge>
                </li>
              ))}
            </ul>
          )}
        </Tile>

        <Tile label="You teach" href="/my-skills" linkLabel="Edit" className="sm:col-span-1 lg:col-span-1">
          {me.teaches.length === 0 ? <EmptyTile icon={Plus} text="Nothing yet." href="/my-skills" cta="Add a skill" compact /> : (
            <ul className="flex flex-col gap-2">
              {me.teaches.slice(0, 4).map((item) => (
                <li key={item.skillId} className="flex items-center gap-2 text-sm">
                  <SkillIcon skillId={item.skillId} size="sm" />
                  <span className="flex-1 truncate font-medium">{getSkill(item.skillId).name}</span>
                  {item.verifiedLevels.length > 0 ? <BadgeCheck className="size-4 text-success" aria-label="Verified" /> : <span className="text-xs text-muted-foreground">{item.selfDeclaredLevel}</span>}
                </li>
              ))}
            </ul>
          )}
        </Tile>

        <Tile label="You learn" href="/my-skills" linkLabel="Edit">
          {me.learns.length === 0 ? <EmptyTile icon={Plus} text="Nothing yet." href="/my-skills" cta="Add a goal" compact /> : (
            <ul className="flex flex-col gap-2">
              {me.learns.slice(0, 4).map((item) => (
                <li key={item.skillId} className="flex items-center gap-2 text-sm">
                  <SkillIcon skillId={item.skillId} size="sm" />
                  <span className="flex-1 truncate font-medium">{getSkill(item.skillId).name}</span>
                  <span className="text-xs text-muted-foreground">→ {item.desiredLevel}</span>
                </li>
              ))}
            </ul>
          )}
        </Tile>

        <Tile label="Verification" href="/verification" linkLabel="Badges" className="sm:col-span-2 lg:col-span-2">
          <div className="flex flex-1 flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="font-display text-3xl font-semibold">{verified.length} of {me.teaches.length || 0}</p>
              <p className="text-sm text-muted-foreground">teaching skills verified by assessment</p>
            </div>
            <Button variant="outline" render={<Link href="/assessments" />} nativeButton={false}><BadgeCheck data-icon="inline-start" />Take an assessment</Button>
          </div>
        </Tile>
      </div>

      {received.length > 0 && (
        <section className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
          <div className="flex items-center justify-between"><h2 className="eyebrow">Waiting for you</h2><Link href="/exchanges" className="text-xs font-medium text-primary hover:underline">Respond in Exchanges</Link></div>
          <ul className="grid gap-3 md:grid-cols-2">
            {received.slice(0, 4).map((exchange) => {
              const from = getUser(otherPartyId(exchange, me.id))
              return (
                <li key={exchange.id} className="flex items-center gap-3 rounded-xl bg-muted/50 p-3">
                  <Inbox className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <p className="min-w-0 flex-1 truncate text-sm"><span className="font-medium">{from?.name ?? 'A student'}</span> wants to learn {getSkill(exchange.learnSkillId).name}{exchange.offerSkillId ? <> <ArrowLeftRight className="inline size-3" aria-label="in exchange for" /> {getSkill(exchange.offerSkillId).name}</> : null}</p>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {state.loadError && <p className="text-sm text-destructive" role="alert">Some data could not be refreshed: {state.loadError}</p>}
    </div>
  )
}

function EmptyTile({ icon: Icon, text, href, cta, compact }: { icon: typeof Plus; text: string; href: string; cta: string; compact?: boolean }) {
  return (
    <div className={cn('flex flex-1 flex-col items-start justify-end gap-3', !compact && 'min-h-32')}>
      <Icon className="size-6 text-muted-foreground" aria-hidden="true" />
      <p className="text-sm text-muted-foreground">{text}</p>
      <Button variant="outline" size="sm" render={<Link href={href} />} nativeButton={false}>{cta}</Button>
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-52 rounded-3xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-72 rounded-2xl sm:col-span-2 lg:row-span-2" />
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-36 rounded-2xl" />)}
      </div>
    </div>
  )
}
