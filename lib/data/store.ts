'use client'

import { useSyncExternalStore } from 'react'
import {
  cancelExchange as cancelExchangeFn,
  completeExchange as completeExchangeFn,
  createExchangeRequest,
  fail,
  ok,
  respondToExchange,
  seedExchanges,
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
  seedSessions,
  type BookSessionInput,
  type Session,
} from './schedule'
import { seedMessages, sendMessage as sendMessageFn, type ChatMessage, type SendMessageInput } from './messages'
import { CURRENT_USER } from './users'

/**
 * Client-side store for everything the exchange flow needs to remember:
 * requests, scheduled sessions and messages. It is persisted to localStorage
 * so it survives reloads and is shared by the Matches, Exchanges, Messages and
 * Schedule pages. All state changes go through the pure functions in the
 * sibling modules, which validate the action before it is applied.
 */

export interface AppState {
  version: 1
  exchanges: SkillExchange[]
  sessions: Session[]
  messages: ChatMessage[]
  /** conversationId -> ISO time the conversation was last opened. */
  lastRead: Record<string, string>
}

const STORAGE_KEY = 'skillswap-exchange-state-v1'

/** Rendered on the server and before hydration; `ready` is false for this exact object. */
const EMPTY_STATE: AppState = { version: 1, exchanges: [], sessions: [], messages: [], lastRead: {} }

const listeners = new Set<() => void>()
let cache: AppState | null = null

function seedState(now: Date): AppState {
  return {
    version: 1,
    exchanges: seedExchanges(now),
    sessions: seedSessions(now),
    messages: seedMessages(now),
    lastRead: { },
  }
}

function isAppState(value: unknown): value is AppState {
  if (typeof value !== 'object' || value === null) return false
  const state = value as Partial<AppState>
  return state.version === 1
    && Array.isArray(state.exchanges)
    && Array.isArray(state.sessions)
    && Array.isArray(state.messages)
    && typeof state.lastRead === 'object' && state.lastRead !== null
}

function persist(state: AppState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Storage can be full or blocked (private mode); the in-memory state still works for this visit.
  }
}

function load(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (isAppState(parsed)) return parsed
    }
  } catch {
    // Corrupt or unreadable data: fall through to a fresh seed.
  }
  const seeded = seedState(new Date())
  persist(seeded)
  return seeded
}

function getSnapshot(): AppState {
  if (cache === null) cache = load()
  return cache
}

function getServerSnapshot(): AppState {
  return EMPTY_STATE
}

function emit() {
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return
    cache = null // another tab changed the data; re-read it
    emit()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

function commit(next: AppState) {
  cache = next
  persist(next)
  emit()
}

/** Apply a validated change. Returns the failure reason without touching state if the action is rejected. */
function apply<T>(change: (state: AppState, now: Date) => Result<{ state: AppState; value: T }>): Result<T> {
  const now = new Date()
  const result = change(getSnapshot(), now)
  if (!result.ok) return result
  commit(result.value.state)
  return ok(result.value.value)
}

const me = CURRENT_USER.id

export const actions = {
  /** Ask someone to teach you a skill, optionally offering one of yours in return. */
  sendRequest(input: Omit<NewExchangeInput, 'initiatorId'>): Result<SkillExchange> {
    return apply((state, now) => {
      const created = createExchangeRequest(state.exchanges, { ...input, initiatorId: me }, now)
      if (!created.ok) return created
      return ok({ state: { ...state, exchanges: created.value.exchanges }, value: created.value.exchange })
    })
  },

  acceptRequest(id: string, responseMessage?: string): Result<null> {
    return apply((state, now) => {
      const updated = respondToExchange(state.exchanges, id, me, 'accepted', now, responseMessage)
      return updated.ok ? ok({ state: { ...state, exchanges: updated.value }, value: null }) : updated
    })
  },

  rejectRequest(id: string, responseMessage?: string): Result<null> {
    return apply((state, now) => {
      const updated = respondToExchange(state.exchanges, id, me, 'rejected', now, responseMessage)
      return updated.ok ? ok({ state: { ...state, exchanges: updated.value }, value: null }) : updated
    })
  },

  /** Withdraw a pending request, or end an accepted exchange (which also cancels its upcoming sessions). */
  cancelExchange(id: string): Result<null> {
    return apply((state, now) => {
      const updated = cancelExchangeFn(state.exchanges, id, me, now)
      if (!updated.ok) return updated
      return ok({ state: { ...state, exchanges: updated.value, sessions: cancelUpcomingForExchange(state.sessions, id, now) }, value: null })
    })
  },

  completeExchange(id: string): Result<null> {
    return apply((state, now) => {
      if (hasUpcomingForExchange(state.sessions, id, now)) {
        return fail('Cancel or finish the upcoming sessions before marking this exchange complete.')
      }
      const updated = completeExchangeFn(state.exchanges, id, me, now)
      return updated.ok ? ok({ state: { ...state, exchanges: updated.value }, value: null }) : updated
    })
  },

  bookSession(input: Omit<BookSessionInput, 'actorId'>): Result<Session> {
    return apply((state, now) => {
      const booked = bookSessionFn(state.sessions, state.exchanges, { ...input, actorId: me }, now)
      if (!booked.ok) return booked
      return ok({ state: { ...state, sessions: booked.value.sessions }, value: booked.value.session })
    })
  },

  rescheduleSession(id: string, change: { startsAt: string; durationMinutes?: number }): Result<null> {
    return apply((state, now) => {
      const updated = rescheduleSessionFn(state.sessions, id, me, change, now)
      return updated.ok ? ok({ state: { ...state, sessions: updated.value }, value: null }) : updated
    })
  },

  cancelSession(id: string): Result<null> {
    return apply((state, now) => {
      const updated = cancelSessionFn(state.sessions, id, me, now)
      return updated.ok ? ok({ state: { ...state, sessions: updated.value }, value: null }) : updated
    })
  },

  completeSession(id: string): Result<null> {
    return apply((state, now) => {
      const updated = completeSessionFn(state.sessions, id, me, now)
      return updated.ok ? ok({ state: { ...state, sessions: updated.value }, value: null }) : updated
    })
  },

  sendMessage(input: Omit<SendMessageInput, 'senderId'>): Result<ChatMessage> {
    return apply((state, now) => {
      const sent = sendMessageFn(state.messages, state.exchanges, { ...input, senderId: me }, now)
      if (!sent.ok) return sent
      return ok({
        state: { ...state, messages: sent.value.messages, lastRead: { ...state.lastRead, [sent.value.message.conversationId]: now.toISOString() } },
        value: sent.value.message,
      })
    })
  },

  markConversationRead(conversationId: string) {
    const state = getSnapshot()
    const latest = state.messages.filter((message) => message.conversationId === conversationId).at(-1)
    if (!latest || (state.lastRead[conversationId] ?? '') >= latest.sentAt) return
    commit({ ...state, lastRead: { ...state.lastRead, [conversationId]: latest.sentAt } })
  },

  /** Throw away local changes and go back to the demo data. */
  resetDemoData() {
    commit(seedState(new Date()))
  },
}

/** Live app state. `ready` is false on the server and during hydration, when `state` is empty. */
export function useAppState(): { state: AppState; ready: boolean } {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  return { state, ready: state !== EMPTY_STATE }
}
