import { fail, ok, otherPartyId, type Result, type SkillExchange } from './exchanges'
import { getSkill } from './skills'

export const MAX_MESSAGE_LENGTH = 2000

export interface MessageResource {
  label: string
  url: string
}

export interface ChatMessage {
  id: string
  conversationId: string
  senderId: string
  body: string
  /** ISO timestamp. */
  sentAt: string
  resource?: MessageResource
}

export interface Conversation {
  id: string
  partnerId: string
  /** e.g. "Machine Learning ↔ DBMS" */
  topic: string
  lastMessage?: ChatMessage
  unread: number
}

/** One conversation per pair of people, whichever way the exchange was started. */
export function conversationIdFor(a: string, b: string): string {
  return `conv:${[a, b].sort().join('|')}`
}

/** People you can message: anyone with an accepted or completed exchange with you. */
export function messageablePartnerIds(exchanges: SkillExchange[], userId: string): string[] {
  const ids: string[] = []
  for (const exchange of exchanges) {
    if (exchange.status !== 'accepted' && exchange.status !== 'completed') continue
    if (exchange.initiatorId !== userId && exchange.respondentId !== userId) continue
    const partnerId = otherPartyId(exchange, userId)
    if (!ids.includes(partnerId)) ids.push(partnerId)
  }
  return ids
}

export function canMessage(exchanges: SkillExchange[], senderId: string, recipientId: string): boolean {
  return messageablePartnerIds(exchanges, senderId).includes(recipientId)
}

function topicFor(exchanges: SkillExchange[], userId: string, partnerId: string): string {
  const relevant = exchanges
    .filter((exchange) => (exchange.status === 'accepted' || exchange.status === 'completed')
      && ((exchange.initiatorId === userId && exchange.respondentId === partnerId)
        || (exchange.initiatorId === partnerId && exchange.respondentId === userId)))
    // Live exchanges first, then most recent.
    .sort((a, b) => (a.status === b.status ? b.createdAt.localeCompare(a.createdAt) : a.status === 'accepted' ? -1 : 1))
  const exchange = relevant[0]
  if (!exchange) return ''
  const learn = getSkill(exchange.learnSkillId).name
  return exchange.offerSkillId ? `${learn} ↔ ${getSkill(exchange.offerSkillId).name}` : learn
}

export function buildConversations(messages: ChatMessage[], exchanges: SkillExchange[], userId: string, lastRead: Record<string, string>): Conversation[] {
  const conversations = messageablePartnerIds(exchanges, userId).map((partnerId): Conversation => {
    const id = conversationIdFor(userId, partnerId)
    const thread = messages.filter((message) => message.conversationId === id)
    const readAt = lastRead[id] ?? ''
    return {
      id,
      partnerId,
      topic: topicFor(exchanges, userId, partnerId),
      lastMessage: thread.length > 0 ? thread[thread.length - 1] : undefined,
      unread: thread.filter((message) => message.senderId !== userId && message.sentAt > readAt).length,
    }
  })
  // Most recent activity first; conversations with no messages last.
  return conversations.sort((a, b) => (b.lastMessage?.sentAt ?? '').localeCompare(a.lastMessage?.sentAt ?? ''))
}

export function isSafeUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

export interface SendMessageInput {
  senderId: string
  recipientId: string
  body: string
  resource?: MessageResource
}

export function sendMessage(messages: ChatMessage[], exchanges: SkillExchange[], input: SendMessageInput, now: Date, id: string = `m-${now.getTime().toString(36)}-${messages.length + 1}`): Result<{ messages: ChatMessage[]; message: ChatMessage }> {
  if (!canMessage(exchanges, input.senderId, input.recipientId)) {
    return fail('You can message someone once they have accepted an exchange with you.')
  }
  const body = input.body.trim()
  if (body.length === 0 && !input.resource) return fail('Write a message first.')
  if (body.length > MAX_MESSAGE_LENGTH) return fail(`Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`)
  if (input.resource && !isSafeUrl(input.resource.url)) return fail('Links must start with http:// or https://.')

  const message: ChatMessage = {
    id,
    conversationId: conversationIdFor(input.senderId, input.recipientId),
    senderId: input.senderId,
    body: body || input.resource!.label,
    sentAt: now.toISOString(),
    ...(input.resource ? { resource: { label: input.resource.label.trim() || input.resource.url, url: input.resource.url } } : {}),
  }
  return ok({ messages: [...messages, message], message })
}

/** Demo conversation with the partner from the seeded accepted exchange. */
export function seedMessages(now: Date): ChatMessage[] {
  const conversationId = conversationIdFor('u-arjun', 'u-ananya')
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString()
  return [
    { id: 'm-seed-1', conversationId, senderId: 'u-arjun', body: 'Thanks for accepting! I have been wanting to get started with ML properly.', sentAt: ago(60 * 24 * 8) },
    { id: 'm-seed-2', conversationId, senderId: 'u-ananya', body: 'Glad to help. Tuesday and Thursday evenings work best for me, does that suit you?', sentAt: ago(60 * 24 * 8 - 20) },
    { id: 'm-seed-3', conversationId, senderId: 'u-ananya', body: 'I booked a follow-up on regression. Bring any questions from the first session.', sentAt: ago(60 * 5) },
  ]
}
