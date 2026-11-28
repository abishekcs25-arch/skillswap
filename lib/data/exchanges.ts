import type { ProficiencyLevel, SkillId } from '@/lib/types'

export type ExchangeStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'completed'

/**
 * A skill exchange between two students.
 *
 * The initiator asks the respondent to teach `learnSkillId`, and (optionally)
 * offers to teach `offerSkillId` in return.
 */
export interface SkillExchange {
  id: string
  initiatorId: string
  respondentId: string
  /** Skill the initiator wants to learn (the respondent teaches it). */
  learnSkillId: SkillId
  learnLevel: ProficiencyLevel
  /** Skill the initiator teaches in return; null for a one-way request. */
  offerSkillId: SkillId | null
  offerLevel: ProficiencyLevel | null
  message: string
  responseMessage?: string
  status: ExchangeStatus
  createdAt: string
  respondedAt?: string
  cancelledAt?: string
  cancelledBy?: string
  completedAt?: string
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

export const ok = <T,>(value: T): Result<T> => ({ ok: true, value })
export const fail = <T = never,>(error: string): Result<T> => ({ ok: false, error })

export interface NewExchangeInput {
  initiatorId: string
  respondentId: string
  learnSkillId: SkillId
  learnLevel: ProficiencyLevel
  offerSkillId: SkillId | null
  offerLevel: ProficiencyLevel | null
  message: string
}

export const MAX_EXCHANGE_MESSAGE = 500

export function isParticipant(exchange: SkillExchange, userId: string): boolean {
  return exchange.initiatorId === userId || exchange.respondentId === userId
}

export function otherPartyId(exchange: SkillExchange, userId: string): string {
  return exchange.initiatorId === userId ? exchange.respondentId : exchange.initiatorId
}

export interface SkillAtLevel {
  skillId: SkillId
  level: ProficiencyLevel
}

/** An exchange from one participant's point of view: what they teach and what they learn. */
export function exchangeTerms(exchange: SkillExchange, userId: string): { teaching: SkillAtLevel | null; learning: SkillAtLevel | null } {
  const requested: SkillAtLevel = { skillId: exchange.learnSkillId, level: exchange.learnLevel }
  const offered: SkillAtLevel | null = exchange.offerSkillId && exchange.offerLevel
    ? { skillId: exchange.offerSkillId, level: exchange.offerLevel }
    : null
  return exchange.initiatorId === userId
    ? { teaching: offered, learning: requested }
    : { teaching: requested, learning: offered }
}

export function exchangesForUser(exchanges: SkillExchange[], userId: string): SkillExchange[] {
  return exchanges.filter((exchange) => isParticipant(exchange, userId))
}

/** Statuses during which the two people are actively working together. */
export function isLive(exchange: SkillExchange): boolean {
  return exchange.status === 'pending' || exchange.status === 'accepted'
}

/** The open (pending or accepted) exchange for this person-and-skill, if any. */
export function findLiveExchange(exchanges: SkillExchange[], initiatorId: string, respondentId: string, learnSkillId: SkillId): SkillExchange | undefined {
  return exchanges.find((exchange) => isLive(exchange)
    && exchange.initiatorId === initiatorId
    && exchange.respondentId === respondentId
    && exchange.learnSkillId === learnSkillId)
}

function replace(exchanges: SkillExchange[], updated: SkillExchange): SkillExchange[] {
  return exchanges.map((exchange) => (exchange.id === updated.id ? updated : exchange))
}

export function createExchangeRequest(exchanges: SkillExchange[], input: NewExchangeInput, now: Date, id: string = `ex-${now.getTime().toString(36)}-${exchanges.length + 1}`): Result<{ exchanges: SkillExchange[]; exchange: SkillExchange }> {
  if (input.initiatorId === input.respondentId) return fail('You cannot send a request to yourself.')
  if (findLiveExchange(exchanges, input.initiatorId, input.respondentId, input.learnSkillId)) {
    return fail('You already have an open request with this person for that skill.')
  }
  const message = input.message.trim()
  if (message.length === 0) return fail('Add a short message so they know what you are hoping to learn.')
  if (message.length > MAX_EXCHANGE_MESSAGE) return fail(`Keep your message under ${MAX_EXCHANGE_MESSAGE} characters.`)
  if ((input.offerSkillId === null) !== (input.offerLevel === null)) return fail('Choose both the skill and the level you are offering.')

  const exchange: SkillExchange = {
    id,
    initiatorId: input.initiatorId,
    respondentId: input.respondentId,
    learnSkillId: input.learnSkillId,
    learnLevel: input.learnLevel,
    offerSkillId: input.offerSkillId,
    offerLevel: input.offerLevel,
    message,
    status: 'pending',
    createdAt: now.toISOString(),
  }
  return ok({ exchanges: [exchange, ...exchanges], exchange })
}

function findExchange(exchanges: SkillExchange[], id: string): Result<SkillExchange> {
  const exchange = exchanges.find((item) => item.id === id)
  return exchange ? ok(exchange) : fail('That exchange no longer exists.')
}

/** The person who received the request accepts or declines it. */
export function respondToExchange(exchanges: SkillExchange[], id: string, actorId: string, decision: 'accepted' | 'rejected', now: Date, responseMessage?: string): Result<SkillExchange[]> {
  const found = findExchange(exchanges, id)
  if (!found.ok) return found
  const exchange = found.value
  if (exchange.respondentId !== actorId) return fail('Only the person who received the request can respond to it.')
  if (exchange.status !== 'pending') return fail(`This request is already ${exchange.status}.`)
  const note = responseMessage?.trim()
  return ok(replace(exchanges, { ...exchange, status: decision, respondedAt: now.toISOString(), ...(note ? { responseMessage: note } : {}) }))
}

/**
 * Withdraw a pending request (initiator only) or end an accepted exchange (either person).
 */
export function cancelExchange(exchanges: SkillExchange[], id: string, actorId: string, now: Date): Result<SkillExchange[]> {
  const found = findExchange(exchanges, id)
  if (!found.ok) return found
  const exchange = found.value
  if (!isParticipant(exchange, actorId)) return fail('You are not part of this exchange.')
  if (exchange.status === 'pending' && exchange.initiatorId !== actorId) return fail('Decline the request instead of cancelling it.')
  if (exchange.status !== 'pending' && exchange.status !== 'accepted') return fail(`This exchange is already ${exchange.status}.`)
  return ok(replace(exchanges, { ...exchange, status: 'cancelled', cancelledAt: now.toISOString(), cancelledBy: actorId }))
}

/** Either person marks an accepted exchange as finished. */
export function completeExchange(exchanges: SkillExchange[], id: string, actorId: string, now: Date): Result<SkillExchange[]> {
  const found = findExchange(exchanges, id)
  if (!found.ok) return found
  const exchange = found.value
  if (!isParticipant(exchange, actorId)) return fail('You are not part of this exchange.')
  if (exchange.status !== 'accepted') return fail('Only an accepted exchange can be marked complete.')
  return ok(replace(exchanges, { ...exchange, status: 'completed', completedAt: now.toISOString() }))
}

function daysAgo(now: Date, days: number): string {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString()
}

/** Demo data for the signed-in student (u-arjun), dated relative to `now`. */
export function seedExchanges(now: Date): SkillExchange[] {
  return [
    {
      id: 'ex-ananya-ml',
      initiatorId: 'u-arjun',
      respondentId: 'u-ananya',
      learnSkillId: 'ml',
      learnLevel: 'Advanced',
      offerSkillId: 'dbms',
      offerLevel: 'Intermediate',
      message: 'I would love to learn Machine Learning from you. I can walk you through DBMS in return.',
      responseMessage: 'Happy to! Tuesday and Thursday evenings work well for me.',
      status: 'accepted',
      createdAt: daysAgo(now, 9),
      respondedAt: daysAgo(now, 8),
    },
    {
      id: 'ex-priya-java',
      initiatorId: 'u-priya',
      respondentId: 'u-arjun',
      learnSkillId: 'java',
      learnLevel: 'Advanced',
      offerSkillId: 'dsa',
      offerLevel: 'Intermediate',
      message: 'Hi Arjun! I want to get comfortable with Java collections. I can help with Data Structures in return.',
      status: 'pending',
      createdAt: daysAgo(now, 1),
    },
    {
      id: 'ex-rohan-dsa',
      initiatorId: 'u-arjun',
      respondentId: 'u-rohan',
      learnSkillId: 'dsa',
      learnLevel: 'Advanced',
      offerSkillId: 'java',
      offerLevel: 'Advanced',
      message: 'Could you help me reach Advanced Data Structures? I can teach Java in return.',
      status: 'pending',
      createdAt: daysAgo(now, 2),
    },
    {
      id: 'ex-karthik-java',
      initiatorId: 'u-karthik',
      respondentId: 'u-arjun',
      learnSkillId: 'java',
      learnLevel: 'Advanced',
      offerSkillId: 'dbms',
      offerLevel: 'Intermediate',
      message: 'Looking to learn OOP and design patterns in Java. Happy to help with DBMS.',
      responseMessage: 'Let us do it.',
      status: 'completed',
      createdAt: daysAgo(now, 40),
      respondedAt: daysAgo(now, 39),
      completedAt: daysAgo(now, 12),
    },
    {
      id: 'ex-sneha-dbms',
      initiatorId: 'u-sneha',
      respondentId: 'u-arjun',
      learnSkillId: 'dbms',
      learnLevel: 'Intermediate',
      offerSkillId: 'python',
      offerLevel: 'Intermediate',
      message: 'Can you help me with DBMS?',
      responseMessage: 'Not a good fit at the moment. Let us connect later.',
      status: 'rejected',
      createdAt: daysAgo(now, 30),
      respondedAt: daysAgo(now, 29),
    },
  ]
}
