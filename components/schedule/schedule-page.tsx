'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, MapPin, Plus, RotateCcw, Video, X, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { PageHeader } from '@/components/shared/page-header'
import { exchangeTerms, otherPartyId, type SkillExchange } from '@/lib/data/exchanges'
import {
  SESSION_DURATIONS,
  SESSION_MODE_LABEL,
  findConflicts,
  isFreeAt,
  isValidDateTime,
  parseLocal,
  suggestSlots,
  toDateKey,
  type Session,
  type SessionMode,
} from '@/lib/data/schedule'
import { getSkill } from '@/lib/data/skills'
import { actions, useAppState } from '@/lib/data/store'
import { currentUser, currentUserId, getUser } from '@/lib/data/store'
import { formatClock, formatDayLabel, formatShortDate, formatWhen } from '@/lib/format'
import { useNow } from '@/hooks/use-now'
import type { SkillId, User } from '@/lib/types'

// The signed-in member; the store only renders these pages once it has loaded.
const me = () => currentUserId()
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DEFAULT_TIME = '19:00'

function partnerOf(session: Session): User | undefined {
  return getUser(session.teacherId === me() ? session.learnerId : session.teacherId)
}

export function SchedulePage() {
  const { state, ready } = useAppState()
  const now = useNow()
  const requestedExchange = useSearchParams().get('exchange')
  const [cursor, setCursor] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [selectedDate, setSelectedDate] = useState(() => toDateKey(new Date()))
  const [showBooking, setShowBooking] = useState(Boolean(requestedExchange))
  const [rescheduling, setRescheduling] = useState<Session | null>(null)

  const days = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay())
    return Array.from({ length: 42 }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index))
  }, [cursor])

  if (!ready) return <ScheduleSkeleton />

  const mine = state.sessions.filter((s) => s.teacherId === me() || s.learnerId === me())
  const upcoming = mine.filter((s) => s.status === 'scheduled').sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const past = mine.filter((s) => s.status !== 'scheduled').sort((a, b) => b.startsAt.localeCompare(a.startsAt))
  const onSelectedDay = mine.filter((s) => s.startsAt.slice(0, 10) === selectedDate).sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const bookable = state.exchanges.filter((e) => e.status === 'accepted' && (e.initiatorId === me() || e.respondentId === me()))
  const todayKey = toDateKey(now)
  const selected = new Date(`${selectedDate}T12:00`)

  function changeMonth(offset: number) {
    setCursor((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1))
  }

  function goToToday() {
    setCursor(new Date(now.getFullYear(), now.getMonth(), 1))
    setSelectedDate(todayKey)
  }

  const cardProps = {
    now,
    onReschedule: (session: Session) => setRescheduling(session),
    onCancel: (session: Session) => {
      const result = actions.cancelSession(session.id)
      if (result.ok) toast.success('Session cancelled')
      else toast.error(result.error)
    },
    onComplete: (session: Session) => {
      const result = actions.completeSession(session.id)
      if (result.ok) toast.success('Session marked complete')
      else toast.error(result.error)
    },
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Schedule"
        description="Book sessions with the people you have accepted exchanges with. We check both of your availability."
        actions={<Button onClick={() => setShowBooking((open) => !open)} disabled={bookable.length === 0}><Plus data-icon="inline-start" />Book session</Button>}
      />

      {bookable.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col gap-2 p-5 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <p>You can book a session once someone accepts an exchange request.</p>
            <Button variant="outline" size="sm" render={<Link href="/exchanges" />} nativeButton={false}>View exchanges</Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-4">
            <div>
              <CardTitle>{MONTHS[cursor.getMonth()]} {cursor.getFullYear()}</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">Select a day to see its sessions or book one.</p>
            </div>
            <div className="flex gap-1">
              <Button variant="outline" size="icon" onClick={() => changeMonth(-1)} aria-label="Previous month"><ChevronLeft /></Button>
              <Button variant="outline" size="icon" onClick={goToToday} aria-label="Go to today"><CalendarDays /></Button>
              <Button variant="outline" size="icon" onClick={() => changeMonth(1)} aria-label="Next month"><ChevronRight /></Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 border-b text-center text-xs font-medium text-muted-foreground">
              {WEEKDAYS.map((day) => <span key={day} className="p-2">{day}</span>)}
            </div>
            <div className="grid grid-cols-7">
              {days.map((day) => {
                const key = toDateKey(day)
                const inMonth = day.getMonth() === cursor.getMonth()
                const daySessions = mine.filter((s) => s.startsAt.slice(0, 10) === key && s.status !== 'cancelled').sort((a, b) => a.startsAt.localeCompare(b.startsAt))
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedDate(key)}
                    aria-label={`${formatShortDate(day)}, ${daySessions.length} session${daySessions.length === 1 ? '' : 's'}`}
                    aria-pressed={selectedDate === key}
                    className={`relative flex min-h-20 flex-col items-start gap-1 border-r border-b p-2 text-left transition-colors hover:bg-muted/60 ${inMonth ? '' : 'bg-muted/20 text-muted-foreground/50'} ${selectedDate === key ? 'bg-secondary ring-2 ring-primary ring-inset' : ''}`}
                  >
                    <span className={`flex size-6 items-center justify-center rounded-full text-xs ${key === todayKey ? 'bg-primary font-semibold text-primary-foreground' : ''}`}>{day.getDate()}</span>
                    {daySessions.slice(0, 2).map((session) => (
                      <span key={session.id} className={`w-full truncate rounded px-1 py-0.5 text-[10px] font-medium ${session.status === 'completed' ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary'}`}>{formatClock(parseLocal(session.startsAt))}</span>
                    ))}
                    {daySessions.length > 2 && <span className="text-[10px] text-muted-foreground">+{daySessions.length - 2} more</span>}
                  </button>
                )
              })}
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6">
          {showBooking && bookable.length > 0 && (
            <BookingForm
              key={requestedExchange ?? 'booking'}
              exchanges={bookable}
              sessions={state.sessions}
              now={now}
              initialExchangeId={requestedExchange ?? undefined}
              initialDate={selectedDate < todayKey ? todayKey : selectedDate}
              onClose={() => setShowBooking(false)}
            />
          )}
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-base">{formatDayLabel(selected, now)}{formatDayLabel(selected, now) !== formatShortDate(selected) ? ` · ${formatShortDate(selected)}` : ''}</CardTitle>
              <Badge variant="secondary">{onSelectedDay.length} session{onSelectedDay.length === 1 ? '' : 's'}</Badge>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {onSelectedDay.length === 0
                ? (
                  <div className="rounded-lg border border-dashed p-6 text-center">
                    <p className="text-sm font-medium text-foreground">Nothing booked</p>
                    <p className="mt-1 text-xs text-muted-foreground">{bookable.length > 0 ? 'Use Book session to plan one for this day.' : 'Accept an exchange to start booking sessions.'}</p>
                  </div>
                )
                : onSelectedDay.map((session) => <SessionCard key={session.id} session={session} {...cardProps} />)}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <SessionList title="Upcoming sessions" empty="No upcoming sessions." sessions={upcoming} {...cardProps} />
        <SessionList title="Past and cancelled" empty="Nothing here yet." sessions={past} {...cardProps} />
      </div>

      <RescheduleDialog key={rescheduling?.id ?? 'none'} session={rescheduling} sessions={state.sessions} now={now} onClose={() => setRescheduling(null)} />
    </div>
  )
}

interface TimingFieldsProps {
  date: string
  time: string
  duration: number
  onDate: (value: string) => void
  onTime: (value: string) => void
  onDuration: (value: number) => void
  partner: User | undefined
  sessions: Session[]
  now: Date
  ignoreSessionId?: string
}

function TimingFields({ date, time, duration, onDate, onTime, onDuration, partner, sessions, now, ignoreSessionId }: TimingFieldsProps) {
  const startsAt = `${date}T${time}`
  const valid = isValidDateTime(startsAt)
  const start = valid ? parseLocal(startsAt) : null
  const past = start !== null && start.getTime() <= now.getTime()
  const conflicts = start && partner ? findConflicts(sessions, [me(), partner.id], start, duration, ignoreSessionId) : []
  const bothFree = start && partner ? isFreeAt(currentUser(), start) && isFreeAt(partner, start) : null

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="session-date">Date</Label>
          <Input id="session-date" type="date" value={date} min={toDateKey(now)} onChange={(event) => onDate(event.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="session-time">Time</Label>
          <Input id="session-time" type="time" value={time} step={300} onChange={(event) => onTime(event.target.value)} />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label>Length</Label>
        <div className="flex flex-wrap gap-2">
          {SESSION_DURATIONS.map((minutes) => (
            <Button key={minutes} type="button" size="sm" variant={duration === minutes ? 'secondary' : 'outline'} aria-pressed={duration === minutes} onClick={() => onDuration(minutes)}>{minutes} min</Button>
          ))}
        </div>
      </div>
      {past && <Hint tone="warn">That time has already passed.</Hint>}
      {conflicts.length > 0 && start && <Hint tone="warn">{conflicts[0].teacherId === me() || conflicts[0].learnerId === me() ? 'You already have' : `${partner?.name ?? 'Your partner'} already has`} a session at {formatClock(parseLocal(conflicts[0].startsAt))} that day.</Hint>}
      {!past && conflicts.length === 0 && bothFree === true && <Hint tone="ok">You are both usually free then.</Hint>}
      {!past && conflicts.length === 0 && bothFree === false && partner && <Hint tone="info">Outside your shared availability. You can still book it if {partner.name.split(' ')[0]} agrees in messages.</Hint>}
    </div>
  )
}

function Hint({ tone, children }: { tone: 'ok' | 'warn' | 'info'; children: React.ReactNode }) {
  const style = tone === 'ok' ? 'text-success' : tone === 'warn' ? 'text-destructive' : 'text-muted-foreground'
  const Icon = tone === 'ok' ? Check : tone === 'warn' ? XCircle : Clock3
  return <p className={`flex items-start gap-2 text-xs ${style}`} role={tone === 'warn' ? 'alert' : undefined}><Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{children}</p>
}

function BookingForm({ exchanges, sessions, now, initialExchangeId, initialDate, onClose }: { exchanges: SkillExchange[]; sessions: Session[]; now: Date; initialExchangeId?: string; initialDate: string; onClose: () => void }) {
  const [exchangeId, setExchangeId] = useState(exchanges.find((e) => e.id === initialExchangeId)?.id ?? exchanges[0].id)
  const exchange = exchanges.find((e) => e.id === exchangeId) ?? exchanges[0]
  const partner = getUser(otherPartyId(exchange, me()))
  const skillChoices = useMemo(() => {
    const terms = exchangeTerms(exchange, me())
    const choices: { skillId: SkillId; label: string }[] = []
    if (terms.learning) choices.push({ skillId: terms.learning.skillId, label: `You learn ${getSkill(terms.learning.skillId).name}` })
    if (terms.teaching) choices.push({ skillId: terms.teaching.skillId, label: `You teach ${getSkill(terms.teaching.skillId).name}` })
    return choices
  }, [exchange])
  const [skillId, setSkillId] = useState<SkillId | null>(null)
  const chosenSkill = skillChoices.find((choice) => choice.skillId === skillId)?.skillId ?? skillChoices[0].skillId
  const [date, setDate] = useState(initialDate)
  // Picking another day on the calendar moves the form to that day.
  useEffect(() => { setDate(initialDate) }, [initialDate])
  const [time, setTime] = useState(DEFAULT_TIME)
  const [duration, setDuration] = useState<number>(60)
  const [mode, setMode] = useState<SessionMode>('video')
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')

  const suggestions = useMemo(
    () => (partner ? suggestSlots(currentUser(), partner, sessions, now, { count: 4, durationMinutes: duration }) : []),
    [partner, sessions, now, duration],
  )

  function submit() {
    const result = actions.bookSession({ exchangeId: exchange.id, skillId: chosenSkill, title, startsAt: `${date}T${time}`, durationMinutes: duration, mode, notes })
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Session booked', { description: `${result.value.title} · ${formatWhen(parseLocal(result.value.startsAt), now)}` })
    onClose()
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="text-base">Book a session</CardTitle>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close booking form"><X /></Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {exchanges.length > 1 && (
          <div className="flex flex-col gap-2">
            <Label>With</Label>
            <div className="flex flex-wrap gap-2">
              {exchanges.map((item) => (
                <Button key={item.id} type="button" size="sm" variant={item.id === exchange.id ? 'secondary' : 'outline'} aria-pressed={item.id === exchange.id} onClick={() => { setExchangeId(item.id); setSkillId(null) }}>
                  {getUser(otherPartyId(item, me()))?.name ?? 'Student'}
                </Button>
              ))}
            </div>
          </div>
        )}
        {exchanges.length === 1 && <p className="text-sm text-muted-foreground">With <span className="font-medium text-foreground">{partner?.name}</span></p>}

        {skillChoices.length > 1 && (
          <div className="flex flex-col gap-2">
            <Label>Topic</Label>
            <div className="flex flex-wrap gap-2">
              {skillChoices.map((choice) => (
                <Button key={choice.skillId} type="button" size="sm" variant={choice.skillId === chosenSkill ? 'secondary' : 'outline'} aria-pressed={choice.skillId === chosenSkill} onClick={() => setSkillId(choice.skillId)}>{choice.label}</Button>
              ))}
            </div>
          </div>
        )}

        {suggestions.length > 0 && (
          <div className="flex flex-col gap-2">
            <Label>Suggested times (you are both free)</Label>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((slot) => {
                const slotDate = slot.startsAt.slice(0, 10)
                const slotTime = slot.startsAt.slice(11, 16)
                const active = slotDate === date && slotTime === time
                return (
                  <Button key={slot.startsAt} type="button" size="sm" variant={active ? 'secondary' : 'outline'} aria-pressed={active} onClick={() => { setDate(slotDate); setTime(slotTime) }}>
                    {formatWhen(parseLocal(slot.startsAt), now)}
                  </Button>
                )
              })}
            </div>
          </div>
        )}

        <TimingFields date={date} time={time} duration={duration} onDate={setDate} onTime={setTime} onDuration={setDuration} partner={partner} sessions={sessions} now={now} />

        <div className="flex flex-col gap-2">
          <Label>Format</Label>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(SESSION_MODE_LABEL) as SessionMode[]).map((value) => (
              <Button key={value} type="button" size="sm" variant={mode === value ? 'secondary' : 'outline'} aria-pressed={mode === value} onClick={() => setMode(value)}>{SESSION_MODE_LABEL[value]}</Button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="session-title">Topic (optional)</Label>
          <Input id="session-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={`${getSkill(chosenSkill).name} session`} maxLength={80} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="session-notes">Notes (optional)</Label>
          <Textarea id="session-notes" value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} maxLength={300} placeholder="What should you both prepare?" />
        </div>

        <div className="flex gap-2">
          <Button className="flex-1" onClick={submit}><Check data-icon="inline-start" />Confirm booking</Button>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
        </div>
      </CardContent>
    </Card>
  )
}

function RescheduleDialog({ session, sessions, now, onClose }: { session: Session | null; sessions: Session[]; now: Date; onClose: () => void }) {
  const [date, setDate] = useState(session?.startsAt.slice(0, 10) ?? '')
  const [time, setTime] = useState(session?.startsAt.slice(11, 16) ?? DEFAULT_TIME)
  const [duration, setDuration] = useState<number>(session?.durationMinutes ?? 60)
  if (!session) return null

  function submit() {
    if (!session) return
    const result = actions.rescheduleSession(session.id, { startsAt: `${date}T${time}`, durationMinutes: duration })
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Session rescheduled', { description: formatWhen(parseLocal(`${date}T${time}`), now) })
    onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reschedule session</DialogTitle>
          <DialogDescription>{session.title} with {partnerOf(session)?.name ?? 'your partner'}. Currently {formatWhen(parseLocal(session.startsAt), now)}.</DialogDescription>
        </DialogHeader>
        <TimingFields date={date} time={time} duration={duration} onDate={setDate} onTime={setTime} onDuration={setDuration} partner={partnerOf(session)} sessions={sessions} now={now} ignoreSessionId={session.id} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Keep current time</Button>
          <Button onClick={submit}>Save new time</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface CardActions {
  now: Date
  onReschedule: (session: Session) => void
  onCancel: (session: Session) => void
  onComplete: (session: Session) => void
}

function SessionList({ title, empty, sessions, ...actionProps }: { title: string; empty: string; sessions: Session[] } & CardActions) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-3">
        {sessions.length === 0 ? <p className="py-4 text-sm text-muted-foreground">{empty}</p> : sessions.map((session) => <SessionCard key={session.id} session={session} {...actionProps} />)}
      </CardContent>
    </Card>
  )
}

function SessionCard({ session, now, onReschedule, onCancel, onComplete }: { session: Session } & CardActions) {
  const partner = partnerOf(session)
  const start = parseLocal(session.startsAt)
  const started = start.getTime() <= now.getTime()
  const teaching = session.teacherId === me()
  return (
    <div className="flex flex-col gap-3 rounded-lg border p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-foreground">{session.title}</p>
          <p className="text-xs text-muted-foreground">{teaching ? 'You teach' : 'You learn'} {getSkill(session.skillId).name} · with {partner?.name ?? 'a student'}</p>
        </div>
        <Badge variant={session.status === 'completed' ? 'secondary' : session.status === 'cancelled' ? 'destructive' : 'outline'}>{session.status === 'scheduled' && started ? 'started' : session.status}</Badge>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><Clock3 className="size-3.5" aria-hidden="true" />{formatWhen(start, now)} · {session.durationMinutes} min</span>
        <span className="flex items-center gap-1">{session.mode === 'video' ? <Video className="size-3.5" aria-hidden="true" /> : <MapPin className="size-3.5" aria-hidden="true" />}{SESSION_MODE_LABEL[session.mode]}</span>
      </div>
      {session.notes && <p className="text-xs text-muted-foreground">{session.notes}</p>}
      {session.status === 'scheduled' && (
        <div className="flex flex-wrap gap-2">
          {started && <Button size="sm" onClick={() => onComplete(session)}><Check data-icon="inline-start" />Mark complete</Button>}
          <Button variant="outline" size="sm" onClick={() => onReschedule(session)}><RotateCcw data-icon="inline-start" />Reschedule</Button>
          <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => onCancel(session)}><X data-icon="inline-start" />Cancel</Button>
        </div>
      )}
    </div>
  )
}

function ScheduleSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <PageHeader title="Schedule" description="Loading your sessions..." />
      <Skeleton className="h-[520px] w-full" />
    </div>
  )
}
