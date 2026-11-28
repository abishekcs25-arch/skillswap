import type { SkillId, TimeOfDay, User, Weekday } from '@/lib/types'
import { fail, ok, type Result, type SkillExchange } from './exchanges'
import { getSkill } from './skills'

export type SessionStatus = 'scheduled' | 'completed' | 'cancelled'
export type SessionMode = 'video' | 'study-room'

export const SESSION_MODE_LABEL: Record<SessionMode, string> = { video: 'Video call', 'study-room': 'Study room' }
export const SESSION_DURATIONS = [30, 45, 60, 90] as const
export const MIN_DURATION = 15
export const MAX_DURATION = 180

export interface Session {
  id: string
  exchangeId: string
  teacherId: string
  learnerId: string
  skillId: SkillId
  title: string
  /** Local date-time, `YYYY-MM-DDTHH:mm` (no timezone). */
  startsAt: string
  durationMinutes: number
  mode: SessionMode
  status: SessionStatus
  notes?: string
  createdAt: string
  cancelledAt?: string
  completedAt?: string
}

export interface BookSessionInput {
  exchangeId: string
  /** The person booking. */
  actorId: string
  /** Which skill of the exchange this session covers. */
  skillId: SkillId
  title?: string
  startsAt: string
  durationMinutes: number
  mode: SessionMode
  notes?: string
}

const WEEKDAY_BY_INDEX: Weekday[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Representative start hour used when suggesting a slot for a part of the day. */
const SUGGESTED_HOUR: Record<TimeOfDay, number> = { Morning: 10, Afternoon: 15, Evening: 19 }

const pad = (value: number) => String(value).padStart(2, '0')

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function toLocalDateTime(date: Date): string {
  return `${toDateKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function parseLocal(value: string): Date {
  return new Date(value)
}

export function isValidDateTime(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) && !Number.isNaN(parseLocal(value).getTime())
}

export function endsAt(session: Pick<Session, 'startsAt' | 'durationMinutes'>): Date {
  return new Date(parseLocal(session.startsAt).getTime() + session.durationMinutes * 60_000)
}

export function timeOfDay(date: Date): TimeOfDay {
  const hour = date.getHours()
  return hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening'
}

export function weekdayOf(date: Date): Weekday {
  return WEEKDAY_BY_INDEX[date.getDay()]
}

export function isFreeAt(user: User, date: Date): boolean {
  return user.availability.byDay[weekdayOf(date)]?.includes(timeOfDay(date)) ?? false
}

export function formatTime(date: Date): string {
  const hours = date.getHours()
  const suffix = hours >= 12 ? 'PM' : 'AM'
  return `${hours % 12 === 0 ? 12 : hours % 12}:${pad(date.getMinutes())} ${suffix}`
}

export function isParticipantIn(session: Session, userId: string): boolean {
  return session.teacherId === userId || session.learnerId === userId
}

/** Scheduled sessions that overlap [start, end) for either person. */
export function findConflicts(sessions: Session[], userIds: string[], start: Date, durationMinutes: number, ignoreId?: string): Session[] {
  const startMs = start.getTime()
  const endMs = startMs + durationMinutes * 60_000
  return sessions.filter((session) => {
    if (session.id === ignoreId || session.status !== 'scheduled') return false
    if (!userIds.some((id) => isParticipantIn(session, id))) return false
    return parseLocal(session.startsAt).getTime() < endMs && endsAt(session).getTime() > startMs
  })
}

function validateTiming(startsAt: string, durationMinutes: number, now: Date): string | null {
  if (!isValidDateTime(startsAt)) return 'Choose a valid date and time.'
  if (parseLocal(startsAt).getTime() <= now.getTime()) return 'Pick a time in the future.'
  if (!Number.isInteger(durationMinutes) || durationMinutes < MIN_DURATION || durationMinutes > MAX_DURATION) {
    return `Sessions can run from ${MIN_DURATION} to ${MAX_DURATION} minutes.`
  }
  return null
}

function describeConflict(conflict: Session, actorId: string): string {
  const start = parseLocal(conflict.startsAt)
  const who = isParticipantIn(conflict, actorId) ? 'You already have' : 'Your partner already has'
  return `${who} a session at ${formatTime(start)} on ${toDateKey(start)}.`
}

export function bookSession(sessions: Session[], exchanges: SkillExchange[], input: BookSessionInput, now: Date, id: string = `s-${now.getTime().toString(36)}-${sessions.length + 1}`): Result<{ sessions: Session[]; session: Session }> {
  const exchange = exchanges.find((item) => item.id === input.exchangeId)
  if (!exchange) return fail('That exchange no longer exists.')
  if (exchange.initiatorId !== input.actorId && exchange.respondentId !== input.actorId) return fail('You are not part of this exchange.')
  if (exchange.status !== 'accepted') return fail('You can only book sessions once a request has been accepted.')

  // The respondent teaches `learnSkillId`; the initiator teaches `offerSkillId` in return.
  let teacherId: string
  let learnerId: string
  if (input.skillId === exchange.learnSkillId) {
    teacherId = exchange.respondentId
    learnerId = exchange.initiatorId
  } else if (exchange.offerSkillId !== null && input.skillId === exchange.offerSkillId) {
    teacherId = exchange.initiatorId
    learnerId = exchange.respondentId
  } else {
    return fail('That skill is not part of this exchange.')
  }

  const timingError = validateTiming(input.startsAt, input.durationMinutes, now)
  if (timingError) return fail(timingError)

  const conflicts = findConflicts(sessions, [teacherId, learnerId], parseLocal(input.startsAt), input.durationMinutes)
  if (conflicts.length > 0) return fail(describeConflict(conflicts[0], input.actorId))

  const session: Session = {
    id,
    exchangeId: exchange.id,
    teacherId,
    learnerId,
    skillId: input.skillId,
    title: input.title?.trim() || `${getSkill(input.skillId).name} session`,
    startsAt: input.startsAt,
    durationMinutes: input.durationMinutes,
    mode: input.mode,
    status: 'scheduled',
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    createdAt: now.toISOString(),
  }
  return ok({ sessions: [...sessions, session], session })
}

function findSession(sessions: Session[], id: string, actorId: string): Result<Session> {
  const session = sessions.find((item) => item.id === id)
  if (!session) return fail('That session no longer exists.')
  if (!isParticipantIn(session, actorId)) return fail('You are not part of this session.')
  return ok(session)
}

function replaceSession(sessions: Session[], updated: Session): Session[] {
  return sessions.map((session) => (session.id === updated.id ? updated : session))
}

export function rescheduleSession(sessions: Session[], id: string, actorId: string, change: { startsAt: string; durationMinutes?: number }, now: Date): Result<Session[]> {
  const found = findSession(sessions, id, actorId)
  if (!found.ok) return found
  const session = found.value
  if (session.status !== 'scheduled') return fail(`A ${session.status} session cannot be rescheduled.`)
  const durationMinutes = change.durationMinutes ?? session.durationMinutes
  const timingError = validateTiming(change.startsAt, durationMinutes, now)
  if (timingError) return fail(timingError)
  const conflicts = findConflicts(sessions, [session.teacherId, session.learnerId], parseLocal(change.startsAt), durationMinutes, session.id)
  if (conflicts.length > 0) return fail(describeConflict(conflicts[0], actorId))
  return ok(replaceSession(sessions, { ...session, startsAt: change.startsAt, durationMinutes }))
}

export function cancelSession(sessions: Session[], id: string, actorId: string, now: Date): Result<Session[]> {
  const found = findSession(sessions, id, actorId)
  if (!found.ok) return found
  if (found.value.status !== 'scheduled') return fail(`This session is already ${found.value.status}.`)
  return ok(replaceSession(sessions, { ...found.value, status: 'cancelled', cancelledAt: now.toISOString() }))
}

/** Mark a session as held. Only possible once it has started. */
export function completeSession(sessions: Session[], id: string, actorId: string, now: Date): Result<Session[]> {
  const found = findSession(sessions, id, actorId)
  if (!found.ok) return found
  const session = found.value
  if (session.status !== 'scheduled') return fail(`This session is already ${session.status}.`)
  if (parseLocal(session.startsAt).getTime() > now.getTime()) return fail('You can mark a session complete once it has started.')
  return ok(replaceSession(sessions, { ...session, status: 'completed', completedAt: now.toISOString() }))
}

/** Cancel every future scheduled session of an exchange (used when the exchange is ended). */
export function cancelUpcomingForExchange(sessions: Session[], exchangeId: string, now: Date): Session[] {
  return sessions.map((session) => session.exchangeId === exchangeId
    && session.status === 'scheduled'
    && parseLocal(session.startsAt).getTime() > now.getTime()
    ? { ...session, status: 'cancelled' as const, cancelledAt: now.toISOString() }
    : session)
}

export function hasUpcomingForExchange(sessions: Session[], exchangeId: string, now: Date): boolean {
  return sessions.some((session) => session.exchangeId === exchangeId
    && session.status === 'scheduled'
    && parseLocal(session.startsAt).getTime() > now.getTime())
}

export interface SuggestedSlot {
  startsAt: string
  day: Weekday
  time: TimeOfDay
}

/**
 * Upcoming times when both people are free, soonest first. Skips slots that
 * clash with either person's existing sessions.
 */
export function suggestSlots(a: User, b: User, sessions: Session[], now: Date, options: { count?: number; horizonDays?: number; durationMinutes?: number } = {}): SuggestedSlot[] {
  const { count = 6, horizonDays = 21, durationMinutes = 60 } = options
  const slots: SuggestedSlot[] = []
  for (let offset = 0; offset <= horizonDays && slots.length < count; offset += 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
    const dayName = weekdayOf(day)
    const shared = (['Morning', 'Afternoon', 'Evening'] as TimeOfDay[]).filter((time) => a.availability.byDay[dayName]?.includes(time) && b.availability.byDay[dayName]?.includes(time))
    for (const time of shared) {
      if (slots.length >= count) break
      const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), SUGGESTED_HOUR[time], 0)
      if (start.getTime() <= now.getTime()) continue
      if (findConflicts(sessions, [a.id, b.id], start, durationMinutes).length > 0) continue
      slots.push({ startsAt: toLocalDateTime(start), day: dayName, time })
    }
  }
  return slots
}

function at(now: Date, dayOffset: number, hour: number, minute = 0): string {
  return toLocalDateTime(new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, hour, minute))
}

/** Days from `now` to the next (direction 1) or previous (direction -1) given weekday, never today. */
function daysToWeekday(now: Date, weekday: Weekday, direction: 1 | -1): number {
  const target = WEEKDAY_BY_INDEX.indexOf(weekday)
  const gap = ((target - now.getDay()) * direction + 7) % 7
  return (gap === 0 ? 7 : gap) * direction
}

/** Demo data tied to the seeded exchanges, dated relative to `now`. */
export function seedSessions(now: Date): Session[] {
  const created = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()
  return [
    {
      id: 's-ml-1',
      exchangeId: 'ex-ananya-ml',
      teacherId: 'u-ananya',
      learnerId: 'u-arjun',
      skillId: 'ml',
      title: 'Machine Learning fundamentals',
      startsAt: at(now, daysToWeekday(now, 'Tue', -1), 19),
      durationMinutes: 60,
      mode: 'video',
      status: 'completed',
      createdAt: created,
      completedAt: at(now, daysToWeekday(now, 'Tue', -1), 20),
    },
    {
      id: 's-ml-2',
      exchangeId: 'ex-ananya-ml',
      teacherId: 'u-ananya',
      learnerId: 'u-arjun',
      skillId: 'ml',
      title: 'Regression and model evaluation',
      startsAt: at(now, daysToWeekday(now, 'Tue', 1), 19),
      durationMinutes: 60,
      mode: 'video',
      status: 'scheduled',
      createdAt: created,
    },
    {
      id: 's-dbms-1',
      exchangeId: 'ex-ananya-ml',
      teacherId: 'u-arjun',
      learnerId: 'u-ananya',
      skillId: 'dbms',
      title: 'SQL joins and indexing',
      startsAt: at(now, daysToWeekday(now, 'Thu', 1), 18, 30),
      durationMinutes: 45,
      mode: 'study-room',
      status: 'scheduled',
      createdAt: created,
    },
  ]
}
