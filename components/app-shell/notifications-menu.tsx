'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeftRight, Bell, CalendarDays, MessageSquare, Star, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { buildConversations } from '@/lib/data/messages'
import { parseLocal } from '@/lib/data/schedule'
import { getSkill } from '@/lib/data/skills'
import { getUser, useAppState, type AppState } from '@/lib/data/store'
import { formatStamp, formatWhen } from '@/lib/format'
import { useNow } from '@/hooks/use-now'
import { cn } from '@/lib/utils'

type Kind = 'request' | 'session' | 'message' | 'review'

interface Notice {
  id: string
  kind: Kind
  title: string
  description: string
  at: string
  when: string
  href: string
}

const ICONS: Record<Kind, LucideIcon> = { request: ArrowLeftRight, session: CalendarDays, message: MessageSquare, review: Star }
const SEEN_KEY = 'skillswap-notifications-seen-v1'
const RECENT_MS = 14 * 24 * 60 * 60 * 1000
const SOON_MS = 48 * 60 * 60 * 1000

function readSeen(): string[] {
  try {
    const raw = window.localStorage.getItem(SEEN_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

function writeSeen(ids: string[]) {
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(ids.slice(-300)))
  } catch {
    // Storage blocked: the dot just comes back next visit.
  }
}

const name = (id: string) => getUser(id)?.name ?? 'A student'

/** Everything worth a nudge, derived from live data and filtered by your Settings. */
function buildNotices(state: AppState, now: Date): Notice[] {
  const me = state.meId
  const prefs = state.notificationPrefs
  const notices: Notice[] = []

  if (prefs.requests) {
    for (const exchange of state.exchanges) {
      const skill = getSkill(exchange.learnSkillId).name
      if (exchange.status === 'pending' && exchange.respondentId === me) {
        notices.push({ id: `req:${exchange.id}`, kind: 'request', title: 'New exchange request', description: `${name(exchange.initiatorId)} wants to learn ${skill}${exchange.offerSkillId ? ` and offers ${getSkill(exchange.offerSkillId).name}` : ''}.`, at: exchange.createdAt, when: formatStamp(new Date(exchange.createdAt), now), href: '/exchanges' })
      }
      if (exchange.initiatorId === me && exchange.respondedAt && (exchange.status === 'accepted' || exchange.status === 'rejected')
        && now.getTime() - new Date(exchange.respondedAt).getTime() < RECENT_MS) {
        notices.push({ id: `resp:${exchange.id}:${exchange.status}`, kind: 'request', title: exchange.status === 'accepted' ? 'Request accepted' : 'Request declined', description: `${name(exchange.respondentId)} ${exchange.status === 'accepted' ? 'accepted' : 'declined'} your ${skill} request.`, at: exchange.respondedAt, when: formatStamp(new Date(exchange.respondedAt), now), href: '/exchanges' })
      }
    }
  }

  if (prefs.sessions) {
    for (const session of state.sessions) {
      if (session.teacherId !== me && session.learnerId !== me) continue
      const start = parseLocal(session.startsAt)
      const partner = name(session.teacherId === me ? session.learnerId : session.teacherId)
      if (session.status === 'scheduled' && start > now && start.getTime() - now.getTime() < SOON_MS) {
        notices.push({ id: `soon:${session.id}:${session.startsAt}`, kind: 'session', title: 'Session coming up', description: `${getSkill(session.skillId).name} with ${partner} · ${formatWhen(start, now)}`, at: new Date().toISOString(), when: formatWhen(start, now), href: '/schedule' })
      }
      if (session.status === 'cancelled' && session.cancelledAt && now.getTime() - new Date(session.cancelledAt).getTime() < RECENT_MS) {
        notices.push({ id: `cancel:${session.id}`, kind: 'session', title: 'Session cancelled', description: `${getSkill(session.skillId).name} with ${partner} on ${formatWhen(start, now)}`, at: session.cancelledAt, when: formatStamp(new Date(session.cancelledAt), now), href: '/schedule' })
      }
    }
  }

  if (prefs.messages) {
    for (const conversation of buildConversations(state.messages, state.exchanges, me, state.lastRead)) {
      if (conversation.unread === 0 || !conversation.lastMessage) continue
      const last = conversation.lastMessage
      notices.push({ id: `msg:${last.id}`, kind: 'message', title: `${name(conversation.partnerId)} sent ${conversation.unread === 1 ? 'a message' : `${conversation.unread} messages`}`, description: last.body, at: last.sentAt, when: formatStamp(new Date(last.sentAt), now), href: `/messages?with=${conversation.partnerId}` })
    }
  }

  for (const review of state.reviews) {
    if (review.reviewee_id !== me || now.getTime() - new Date(review.created_at).getTime() > RECENT_MS) continue
    notices.push({ id: `rev:${review.id}`, kind: 'review', title: `New ${review.rating}-star review`, description: review.comment || `${name(review.reviewer_id)} rated your exchange.`, at: review.created_at, when: formatStamp(new Date(review.created_at), now), href: '/profile' })
  }

  return notices.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12)
}

export function NotificationsMenu() {
  const router = useRouter()
  const { state, ready } = useAppState()
  const now = useNow()
  const [seen, setSeen] = useState<string[]>([])

  useEffect(() => setSeen(readSeen()), [])

  const notices = useMemo(() => (ready ? buildNotices(state, now) : []), [ready, state, now])
  const unread = notices.filter((notice) => !seen.includes(notice.id))

  const markSeen = (ids: string[]) => {
    const next = Array.from(new Set([...seen, ...ids]))
    setSeen(next)
    writeSeen(next)
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" className="relative" aria-label={unread.length > 0 ? `Notifications, ${unread.length} unread` : 'Notifications'} />}
      >
        <Bell />
        {unread.length > 0 && (
          <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
            {unread.length > 9 ? '9+' : unread.length}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center justify-between">
            <span className="text-sm font-semibold text-foreground">Notifications</span>
            {unread.length > 0 && <span className="text-xs font-normal text-muted-foreground">{unread.length} new</span>}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {notices.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">{ready ? 'You are all caught up.' : 'Loading…'}</p>
          ) : notices.map((notice) => {
            const Icon = ICONS[notice.kind]
            const isNew = !seen.includes(notice.id)
            return (
              <DropdownMenuItem key={notice.id} onClick={() => { markSeen([notice.id]); router.push(notice.href) }} className="items-start gap-3 py-2">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-secondary text-primary"><Icon /></span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className={cn('text-sm text-foreground', isNew && 'font-medium')}>{notice.title}</span>
                  <span className="line-clamp-2 text-xs text-muted-foreground">{notice.description}</span>
                  <span className="text-xs text-muted-foreground">{notice.when}</span>
                </span>
                {isNew && <span aria-label="New" className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuGroup>
        {notices.length > 0 && <>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem disabled={unread.length === 0} onClick={() => markSeen(notices.map((notice) => notice.id))} className="justify-center text-primary">
              Mark all as read
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
