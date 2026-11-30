'use client'

import { useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import {
  cancelExchange as cancelExchangeFn,
  completeExchange as completeExchangeFn,
  createExchangeRequest,
  fail,
  ok,
  otherPartyId,
  respondToExchange,
  type ExchangeStatus,
  type NewExchangeInput,
  type Result,
  type SkillExchange,
} from './exchanges'
import {
  bookSession as bookSessionFn,
  cancelSession as cancelSessionFn,
  cancelUpcomingForExchange,
  completeSession as completeSessionFn,
  hasUpcomingForExchange,
  rescheduleSession as rescheduleSessionFn,
  toLocalDateTime,
  type BookSessionInput,
  type Session,
  type SessionMode,
  type SessionStatus,
} from './schedule'
import { sendMessage as sendMessageFn, type ChatMessage, type SendMessageInput } from './messages'
import { averageRating, DEFAULT_NOTIFICATION_PREFS, loadDirectory, type NotificationPrefs, type ReviewRow } from './directory'
import type { ProficiencyLevel, SkillId, User } from '@/lib/types'

/**
 * Shared client store for exchanges, sessions, messages, reviews and the
 * member directory. The data lives in Supabase; this store keeps a copy in
 * memory so Matches, Exchanges, Messages, Schedule, Explore and the Dashboard
 * stay in sync. Every action is validated by the pure functions in the sibling
 * modules, applied straight away, then written to Supabase. If a write fails
 * the store reloads from the server and shows the error.
 */

export interface AppState {
  version: 2
  meId: string
  users: User[]
  exchanges: SkillExchange[]
  sessions: Session[]
  messages: ChatMessage[]
  reviews: ReviewRow[]
  /** False until the reviews table exists (integration migration not run yet). */
  reviewsAvailable: boolean
  /** userId -> shown in Explore and matching. */
  /** Your own notification preferences (Settings). */
  notificationPrefs: NotificationPrefs
  discoverable: Record<string, boolean>
  /** conversationId -> ISO time the conversation was last opened. */
  lastRead: Record<string, string>
  loadError: string | null
}

/** Rendered on the server and before the first load; `ready` is false for this exact object. */
const EMPTY_STATE: AppState = {
  version: 2,
  meId: '',
  users: [],
  exchanges: [],
  sessions: [],
  messages: [],
  reviews: [],
  reviewsAvailable: false,
  discoverable: {},
  notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
  lastRead: {},
  loadError: null,
}

const POLL_MS = 15_000

const listeners = new Set<() => void>()
let cache: AppState = EMPTY_STATE
let loading: Promise<void> | null = null
let pollTimer: ReturnType<typeof setInterval> | null = null

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

interface ExchangeRow {
  id: string
  requester_id: string
  recipient_id: string
  skill_id: string
  learn_level: string | null
  offer_skill_id: string | null
  offer_level: string | null
  message: string | null
  response_message: string | null
  status: string
  created_at: string
  responded_at: string | null
  cancelled_at: string | null
  cancelled_by: string | null
  completed_at: string | null
}

interface SessionRow {
  id: string
  exchange_request_id: string
  teacher_id: string
  learner_id: string
  skill_id: string
  title: string | null
  starts_at: string
  duration_minutes: number
  mode: string | null
  status: string
  notes: string | null
  created_at: string
  cancelled_at: string | null
  completed_at: string | null
}

interface MessageRow {
  id: string
  conversation_id: string
  sender_id: string
  recipient_id: string
  body: string
  resource_label: string | null
  resource_url: string | null
  sent_at: string
}

/** Postgres returns "+00:00" times, the app writes "Z" times; normalise so string comparisons and sorting work. */
const iso = (value: string): string => new Date(value).toISOString()
const isoOrUndefined = (value: string | null): string | undefined => (value ? iso(value) : undefined)

const level = (value: string | null): ProficiencyLevel =>
  value === 'Advanced' || value === 'Intermediate' ? value : 'Beginner'

function exchangeFromRow(row: ExchangeRow): SkillExchange {
  return {
    id: row.id,
    initiatorId: row.requester_id,
    respondentId: row.recipient_id,
    learnSkillId: row.skill_id as SkillId,
    learnLevel: level(row.learn_level),
    offerSkillId: (row.offer_skill_id as SkillId | null) ?? null,
    offerLevel: row.offer_skill_id ? level(row.offer_level) : null,
    message: row.message ?? '',
    responseMessage: row.response_message ?? undefined,
    status: row.status as ExchangeStatus,
    createdAt: iso(row.created_at),
    respondedAt: isoOrUndefined(row.responded_at),
    cancelledAt: isoOrUndefined(row.cancelled_at),
    cancelledBy: row.cancelled_by ?? undefined,
    completedAt: isoOrUndefined(row.completed_at),
  }
}

function exchangeToRow(exchange: SkillExchange) {
  return {
    id: exchange.id,
    requester_id: exchange.initiatorId,
    recipient_id: exchange.respondentId,
    skill_id: exchange.learnSkillId,
    learn_level: exchange.learnLevel,
    offer_skill_id: exchange.offerSkillId,
    offer_level: exchange.offerLevel,
    message: exchange.message,
    response_message: exchange.responseMessage ?? null,
    status: exchange.status,
    created_at: exchange.createdAt,
    updated_at: new Date().toISOString(),
    responded_at: exchange.respondedAt ?? null,
    cancelled_at: exchange.cancelledAt ?? null,
    cancelled_by: exchange.cancelledBy ?? null,
    completed_at: exchange.completedAt ?? null,
  }
}

/** The sessions table only accepts 'online' and 'in_person' (sessions_mode_check). */
const MODE_TO_DB: Record<SessionMode, 'online' | 'in_person'> = { video: 'online', 'study-room': 'in_person' }

function modeFromDb(value: string | null): SessionMode {
  return value === 'in_person' || value === 'study-room' ? 'study-room' : 'video'
}

function sessionFromRow(row: SessionRow): Session {
  return {
    id: row.id,
    exchangeId: row.exchange_request_id,
    teacherId: row.teacher_id,
    learnerId: row.learner_id,
    skillId: row.skill_id as SkillId,
    title: row.title ?? '',
    startsAt: toLocalDateTime(new Date(row.starts_at)),
    durationMinutes: row.duration_minutes,
    mode: modeFromDb(row.mode),
    status: row.status as SessionStatus,
    notes: row.notes ?? undefined,
    createdAt: iso(row.created_at),
    cancelledAt: isoOrUndefined(row.cancelled_at),
    completedAt: isoOrUndefined(row.completed_at),
  }
}

function sessionToRow(session: Session) {
  return {
    id: session.id,
    exchange_request_id: session.exchangeId,
    teacher_id: session.teacherId,
    learner_id: session.learnerId,
    skill_id: session.skillId,
    title: session.title,
    // startsAt is local wall-clock time; store it as a real instant.
    starts_at: new Date(session.startsAt).toISOString(),
    duration_minutes: session.durationMinutes,
    mode: MODE_TO_DB[session.mode],
    status: session.status,
    notes: session.notes ?? null,
    created_at: session.createdAt,
    updated_at: new Date().toISOString(),
    cancelled_at: session.cancelledAt ?? null,
    completed_at: session.completedAt ?? null,
  }
}

function messageFromRow(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    body: row.body,
    sentAt: iso(row.sent_at),
    resource: row.resource_url ? { label: row.resource_label ?? row.resource_url, url: row.resource_url } : undefined,
  }
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

function emit() {
  listeners.forEach((listener) => listener())
}

function commit(next: AppState) {
  cache = next
  emit()
}

export function describeError(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) return String((error as { message: unknown }).message)
  return 'Something went wrong while talking to the server.'
}

async function fetchState(): Promise<AppState> {
  const supabase = createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) throw new Error('You are signed out. Log in again to continue.')

  const [directory, exchangesRes, sessionsRes, messagesRes, readsRes] = await Promise.all([
    loadDirectory(supabase),
    supabase.from('exchange_requests').select('*').order('created_at', { ascending: false }),
    supabase.from('sessions').select('*').order('starts_at', { ascending: true }),
    supabase.from('messages').select('*').order('sent_at', { ascending: true }),
    supabase.from('conversation_reads').select('conversation_id, last_read_at').eq('user_id', user.id),
  ])

  for (const res of [exchangesRes, sessionsRes, messagesRes]) if (res.error) throw res.error

  const lastRead: Record<string, string> = {}
  for (const row of (readsRes.data ?? []) as { conversation_id: string; last_read_at: string }[]) {
    lastRead[row.conversation_id] = iso(row.last_read_at)
  }

  return {
    version: 2,
    meId: user.id,
    users: directory.users,
    exchanges: ((exchangesRes.data ?? []) as ExchangeRow[]).map(exchangeFromRow),
    sessions: ((sessionsRes.data ?? []) as SessionRow[]).map(sessionFromRow),
    messages: ((messagesRes.data ?? []) as MessageRow[]).map(messageFromRow),
    reviews: directory.reviews,
    reviewsAvailable: directory.reviewsAvailable,
    discoverable: directory.discoverable,
    notificationPrefs: directory.notificationPrefs[user.id] ?? DEFAULT_NOTIFICATION_PREFS,
    lastRead,
    loadError: null,
  }
}

/** Reload everything from Supabase. Concurrent calls share one request. */
export function refresh(): Promise<void> {
  if (loading) return loading
  loading = fetchState()
    .then((next) => commit(next))
    .catch((error: unknown) => {
      // Keep whatever we already had and surface the error to the pages.
      commit({ ...cache, version: 2, loadError: describeError(error) })
    })
    .finally(() => {
      loading = null
    })
  return loading
}

function startPolling() {
  if (pollTimer || typeof window === 'undefined') return
  pollTimer = setInterval(() => {
    if (document.visibilityState === 'visible') void refresh()
  }, POLL_MS)
}

function stopPolling() {
  if (pollTimer) clearInterval(pollTimer)
  pollTimer = null
}

function getSnapshot(): AppState {
  return cache
}

function getServerSnapshot(): AppState {
  return EMPTY_STATE
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (cache.meId === '' || cache.loadError) void refresh()
  startPolling()
  const onFocus = () => void refresh()
  window.addEventListener('focus', onFocus)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('focus', onFocus)
    if (listeners.size === 0) stopPolling()
  }
}

/** Forget everything (on sign-out, so the next person starts clean). */
export function resetStore() {
  stopPolling()
  commit(EMPTY_STATE)
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

function persist(label: string, write: () => PromiseLike<{ error: unknown }>) {
  const onError = (error: unknown) => {
    toast.error(`${label} was not saved`, { description: describeError(error) })
    void refresh()
  }
  Promise.resolve(write()).then(({ error }) => {
    if (error) onError(error)
  }, onError)
}

function changed<T extends { id: string }>(before: T[], after: T[]): T[] {
  const old = new Map(before.map((item) => [item.id, item]))
  return after.filter((item) => old.get(item.id) !== item)
}


function saveExchanges(
  label: string,
  before: SkillExchange[],
  after: SkillExchange[]
) {
  const changedRows = changed(before, after)

  if (changedRows.length === 0) return

  const existingIds = new Set(before.map((exchange) => exchange.id))

  const newRows = changedRows
    .filter((exchange) => !existingIds.has(exchange.id))
    .map(exchangeToRow)

  const updatedRows = changedRows
    .filter((exchange) => existingIds.has(exchange.id))
    .map(exchangeToRow)

  persist(label, async () => {
    const supabase = createClient()

    const operations = [
      ...(newRows.length > 0
        ? [supabase.from('exchange_requests').insert(newRows)]
        : []),

      ...updatedRows.map((row) =>
        supabase
          .from('exchange_requests')
          .update(row)
          .eq('id', row.id)
      ),
    ]

    const results = await Promise.all(operations)
    const failed = results.find((result) => result.error)

    return { error: failed?.error ?? null }
  })
}


function saveSessions(label: string, before: Session[], after: Session[]) {
  const rows = changed(before, after).map(sessionToRow)
  if (rows.length === 0) return
  persist(label, () => createClient().from('sessions').upsert(rows))
}

function requireMe(): Result<string> {
  if (!cache.meId) return fail('Still loading your account. Try again in a moment.')
  return ok(cache.meId)
}

const newId = () => crypto.randomUUID()

function writeReadMarker(conversationId: string, at: string) {
  const me = cache.meId
  if (!me) return
  // Supabase queries only run once awaited, so hand it to persist() rather than dropping it.
  persist('Read status', () =>
    createClient()
      .from('conversation_reads')
      .upsert({ conversation_id: conversationId, user_id: me, last_read_at: at }, { onConflict: 'conversation_id,user_id' }),
  )
}

function withRatings(users: User[], reviews: ReviewRow[]): User[] {
  return users.map((user) => {
    const received = reviews.filter((review) => review.reviewee_id === user.id)
    const rating = averageRating(received)
    return rating === user.rating && received.length === user.reviewCount ? user : { ...user, rating, reviewCount: received.length }
  })
}

function respond(id: string, decision: 'accepted' | 'rejected', responseMessage?: string): Result<null> {
  const me = requireMe()
  if (!me.ok) return me
  const updated = respondToExchange(cache.exchanges, id, me.value, decision, new Date(), responseMessage)
  if (!updated.ok) return updated
  const before = cache.exchanges
  commit({ ...cache, exchanges: updated.value })
  saveExchanges('Your response', before, updated.value)
  return ok(null)
}

export const actions = {
  /** Ask someone to teach you a skill, optionally offering one of yours in return. */
  sendRequest(input: Omit<NewExchangeInput, 'initiatorId'>): Result<SkillExchange> {
    const me = requireMe()
    if (!me.ok) return me
    const created = createExchangeRequest(cache.exchanges, { ...input, initiatorId: me.value }, new Date(), newId())
    if (!created.ok) return created
    const before = cache.exchanges
    commit({ ...cache, exchanges: created.value.exchanges })
    saveExchanges('Your request', before, created.value.exchanges)
    return ok(created.value.exchange)
  },

  acceptRequest(id: string, responseMessage?: string): Result<null> {
    return respond(id, 'accepted', responseMessage)
  },

  rejectRequest(id: string, responseMessage?: string): Result<null> {
    return respond(id, 'rejected', responseMessage)
  },

  /** Withdraw a pending request, or end an accepted exchange (which also cancels its upcoming sessions). */
  cancelExchange(id: string): Result<null> {
    const me = requireMe()
    if (!me.ok) return me
    const now = new Date()
    const updated = cancelExchangeFn(cache.exchanges, id, me.value, now)
    if (!updated.ok) return updated
    const sessions = cancelUpcomingForExchange(cache.sessions, id, now)
    const before = cache
    commit({ ...cache, exchanges: updated.value, sessions })
    saveExchanges('The cancellation', before.exchanges, updated.value)
    saveSessions('Session cancellations', before.sessions, sessions)
    return ok(null)
  },

  completeExchange(id: string): Result<null> {
    const me = requireMe()
    if (!me.ok) return me
    const now = new Date()
    if (hasUpcomingForExchange(cache.sessions, id, now)) {
      return fail('Cancel or finish the upcoming sessions before marking this exchange complete.')
    }
    const updated = completeExchangeFn(cache.exchanges, id, me.value, now)
    if (!updated.ok) return updated
    const before = cache.exchanges
    commit({ ...cache, exchanges: updated.value })
    saveExchanges('Completing the exchange', before, updated.value)
    return ok(null)
  },

  bookSession(input: Omit<BookSessionInput, 'actorId'>): Result<Session> {
    const me = requireMe()
    if (!me.ok) return me
    const booked = bookSessionFn(cache.sessions, cache.exchanges, { ...input, actorId: me.value }, new Date(), newId())
    if (!booked.ok) return booked
    const before = cache.sessions
    commit({ ...cache, sessions: booked.value.sessions })
    saveSessions('The session', before, booked.value.sessions)
    return ok(booked.value.session)
  },

  rescheduleSession(id: string, change: { startsAt: string; durationMinutes?: number }): Result<null> {
    const me = requireMe()
    if (!me.ok) return me
    const updated = rescheduleSessionFn(cache.sessions, id, me.value, change, new Date())
    if (!updated.ok) return updated
    const before = cache.sessions
    commit({ ...cache, sessions: updated.value })
    saveSessions('The new time', before, updated.value)
    return ok(null)
  },

  cancelSession(id: string): Result<null> {
    const me = requireMe()
    if (!me.ok) return me
    const updated = cancelSessionFn(cache.sessions, id, me.value, new Date())
    if (!updated.ok) return updated
    const before = cache.sessions
    commit({ ...cache, sessions: updated.value })
    saveSessions('The cancellation', before, updated.value)
    return ok(null)
  },

  completeSession(id: string): Result<null> {
    const me = requireMe()
    if (!me.ok) return me
    const updated = completeSessionFn(cache.sessions, id, me.value, new Date())
    if (!updated.ok) return updated
    const before = cache.sessions
    commit({ ...cache, sessions: updated.value })
    saveSessions('Completing the session', before, updated.value)
    return ok(null)
  },

  sendMessage(input: Omit<SendMessageInput, 'senderId'>): Result<ChatMessage> {
    const me = requireMe()
    if (!me.ok) return me
    const sent = sendMessageFn(cache.messages, cache.exchanges, { ...input, senderId: me.value }, new Date(), newId())
    if (!sent.ok) return sent
    const message = sent.value.message
    commit({
      ...cache,
      messages: sent.value.messages,
      lastRead: { ...cache.lastRead, [message.conversationId]: message.sentAt },
    })
    persist('Your message', () =>
      createClient().from('messages').insert({
        id: message.id,
        conversation_id: message.conversationId,
        sender_id: me.value,
        recipient_id: input.recipientId,
        body: message.body,
        resource_label: message.resource?.label ?? null,
        resource_url: message.resource?.url ?? null,
        sent_at: message.sentAt,
      }),
    )
    writeReadMarker(message.conversationId, message.sentAt)
    return ok(message)
  },

  markConversationRead(conversationId: string) {
    const latest = cache.messages.filter((message) => message.conversationId === conversationId).at(-1)
    if (!latest || (cache.lastRead[conversationId] ?? '') >= latest.sentAt) return
    commit({ ...cache, lastRead: { ...cache.lastRead, [conversationId]: latest.sentAt } })
    writeReadMarker(conversationId, latest.sentAt)
  },

  /** Rate your partner once an exchange is completed. One review per person per exchange; sending again edits it. */
  submitReview(input: { exchangeId: string; rating: number; comment: string }): Result<ReviewRow> {
    const me = requireMe()
    if (!me.ok) return me
    if (!cache.reviewsAvailable) return fail('Reviews are not set up in the database yet. Run the integration migration first.')
    const exchange = cache.exchanges.find((item) => item.id === input.exchangeId)
    if (!exchange) return fail('That exchange no longer exists.')
    if (exchange.status !== 'completed') return fail('You can review your partner once the exchange is completed.')
    if (exchange.initiatorId !== me.value && exchange.respondentId !== me.value) return fail('You were not part of this exchange.')
    const rating = Math.round(input.rating)
    if (!(rating >= 1 && rating <= 5)) return fail('Choose a rating from 1 to 5 stars.')
    const comment = input.comment.trim()
    if (comment.length > 1000) return fail('Keep your review under 1000 characters.')

    const existing = cache.reviews.find((review) => review.exchange_request_id === exchange.id && review.reviewer_id === me.value)
    const review: ReviewRow = {
      id: existing?.id ?? newId(),
      exchange_request_id: exchange.id,
      reviewer_id: me.value,
      reviewee_id: otherPartyId(exchange, me.value),
      // The skill the reviewer learned from their partner.
      skill_id: exchange.initiatorId === me.value ? exchange.learnSkillId : exchange.offerSkillId ?? exchange.learnSkillId,
      rating,
      comment,
      created_at: existing?.created_at ?? new Date().toISOString(),
    }
    const reviews = existing ? cache.reviews.map((item) => (item.id === review.id ? review : item)) : [review, ...cache.reviews]
    commit({ ...cache, reviews, users: withRatings(cache.users, reviews) })
    persist('Your review', () =>
      createClient()
        .from('reviews')
        .upsert({ ...review, updated_at: new Date().toISOString() }, { onConflict: 'exchange_request_id,reviewer_id' }),
    )
    return ok(review)
  },
}

// ---------------------------------------------------------------------------
// Hooks and lookups
// ---------------------------------------------------------------------------

/** Live app state. `ready` is false on the server and until the first load from Supabase finishes. */
export function useAppState(): { state: AppState; ready: boolean } {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  return { state, ready: state.meId !== '' }
}

/** The signed-in member's id ('' until loaded). */
export function currentUserId(): string {
  return cache.meId
}

const PLACEHOLDER: Omit<User, 'id'> = {
  name: 'You',
  email: '',
  headline: '',
  college: '',
  city: '',
  bio: '',
  rating: 0,
  reviewCount: 0,
  completedSessions: 0,
  teaches: [],
  learns: [],
  availability: { byDay: {} },
  role: 'member',
}

/** The signed-in member, or a blank placeholder until their profile loads. */
export function currentUser(): User {
  return cache.users.find((user) => user.id === cache.meId) ?? { id: cache.meId, ...PLACEHOLDER }
}

export function getUser(id: string): User | undefined {
  return cache.users.find((user) => user.id === id)
}

/** Everyone except you who has chosen to appear in Explore and matching. */
export function otherMembers(state: AppState = cache): User[] {
  return state.users.filter((user) => user.id !== state.meId && state.discoverable[user.id] !== false)
}

export function reviewsFor(userId: string, state: AppState = cache): ReviewRow[] {
  return state.reviews.filter((review) => review.reviewee_id === userId)
}
