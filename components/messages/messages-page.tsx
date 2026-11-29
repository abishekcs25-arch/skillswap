'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { CalendarDays, FileText, Link2, Search, Send, X } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { PageHeader } from '@/components/shared/page-header'
import { UserAvatar } from '@/components/shared/user-avatar'
import { otherPartyId } from '@/lib/data/exchanges'
import { buildConversations, conversationIdFor, MAX_MESSAGE_LENGTH, type ChatMessage, type Conversation } from '@/lib/data/messages'
import { actions, useAppState } from '@/lib/data/store'
import { currentUser, currentUserId, getUser } from '@/lib/data/store'
import { formatClock, formatDayLabel, formatStamp } from '@/lib/format'
import { useNow } from '@/hooks/use-now'

// The signed-in member; the store only renders these pages once it has loaded.
const me = () => currentUserId()

export function MessagesPage() {
  const { state, ready } = useAppState()
  const now = useNow()
  const searchParams = useSearchParams()
  const requestedPartner = searchParams.get('with')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const conversations = useMemo(
    () => buildConversations(state.messages, state.exchanges, me(), state.lastRead),
    [state.messages, state.exchanges, state.lastRead],
  )

  // Open the conversation named in the URL (?with=<partner id>), otherwise the most recent one.
  const requestedId = requestedPartner ? conversationIdFor(me(), requestedPartner) : null
  const activeId = [selectedId, requestedId].find((id) => id && conversations.some((c) => c.id === id)) ?? conversations[0]?.id ?? null
  const active = conversations.find((c) => c.id === activeId) ?? null
  const activeUnread = active?.unread ?? 0
  const bookingExchange = active
    ? state.exchanges.find((e) => e.status === 'accepted' && (e.initiatorId === me() || e.respondentId === me()) && otherPartyId(e, me()) === active.partnerId)
    : undefined

  useEffect(() => {
    if (activeId && activeUnread > 0) actions.markConversationRead(activeId)
  }, [activeId, activeUnread])

  if (!ready) return <MessagesSkeleton />

  const filtered = conversations.filter((conversation) => {
    const partner = getUser(conversation.partnerId)
    return `${partner?.name ?? ''} ${conversation.topic}`.toLowerCase().includes(query.trim().toLowerCase())
  })

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Messages" description="Talk with the people you are exchanging skills with, and share resources." />
      {conversations.length === 0 ? <NoConversations /> : (
        <Card className="overflow-hidden">
          <div className="grid min-h-[650px] md:grid-cols-[300px_1fr]">
            <aside className="flex flex-col border-b md:border-r md:border-b-0">
              <div className="flex flex-col gap-1 p-4">
                <h2 className="font-semibold text-foreground">Conversations</h2>
                <p className="text-xs text-muted-foreground">{conversations.length} learning partner{conversations.length === 1 ? '' : 's'}</p>
              </div>
              <div className="px-4 pb-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search conversations" className="pl-8" aria-label="Search conversations" />
                </div>
              </div>
              <Separator />
              <div className="flex flex-col overflow-y-auto">
                {filtered.length === 0 && <p className="p-4 text-sm text-muted-foreground">No conversations match &ldquo;{query}&rdquo;.</p>}
                {filtered.map((conversation) => (
                  <ConversationRow key={conversation.id} conversation={conversation} selected={conversation.id === activeId} now={now} onSelect={() => setSelectedId(conversation.id)} />
                ))}
              </div>
            </aside>

            {active && <Thread key={active.id} conversation={active} messages={state.messages.filter((m) => m.conversationId === active.id)} now={now} bookingExchangeId={bookingExchange?.id} />}
          </div>
        </Card>
      )}
    </div>
  )
}

function ConversationRow({ conversation, selected, now, onSelect }: { conversation: Conversation; selected: boolean; now: Date; onSelect: () => void }) {
  const partner = getUser(conversation.partnerId)
  const name = partner?.name ?? 'Unknown student'
  const last = conversation.lastMessage
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? 'true' : undefined}
      className={`flex items-start gap-3 border-b p-4 text-left transition-colors hover:bg-muted/60 ${selected ? 'bg-secondary/60' : ''}`}
    >
      <UserAvatar name={name} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-medium text-foreground">{name}</span>
          {last && <span className="shrink-0 text-[11px] text-muted-foreground">{formatStamp(new Date(last.sentAt), now)}</span>}
        </span>
        <span className="mt-1 flex items-center justify-between gap-2">
          <span className="truncate text-xs text-muted-foreground">{last ? `${last.senderId === me() ? 'You: ' : ''}${last.body}` : 'No messages yet. Say hello!'}</span>
          {conversation.unread > 0 && <Badge className="size-5 justify-center rounded-full px-0 text-[10px]">{conversation.unread}</Badge>}
        </span>
        <span className="mt-1 block truncate text-[11px] text-primary">{conversation.topic}</span>
      </span>
    </button>
  )
}

function Thread({ conversation, messages, now, bookingExchangeId }: { conversation: Conversation; messages: ChatMessage[]; now: Date; bookingExchangeId?: string }) {
  const partner = getUser(conversation.partnerId)
  const name = partner?.name ?? 'Unknown student'
  const [draft, setDraft] = useState('')
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const [linkLabel, setLinkLabel] = useState('')
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length])

  function send(resource?: { label: string; url: string }) {
    const result = actions.sendMessage({ recipientId: conversation.partnerId, body: draft, resource })
    if (!result.ok) {
      toast.error(result.error)
      return false
    }
    setDraft('')
    return true
  }

  function shareLink() {
    const url = linkUrl.trim()
    if (send({ label: linkLabel.trim() || url, url })) {
      setLinkUrl('')
      setLinkLabel('')
      setLinkOpen(false)
    }
  }

  let lastDay = ''
  return (
    <section className="flex min-w-0 flex-col">
      <header className="flex items-center justify-between gap-3 border-b p-4">
        <div className="flex min-w-0 items-center gap-3">
          <UserAvatar name={name} className="size-10" />
          <div className="min-w-0">
            <h2 className="truncate font-semibold text-foreground">{name}</h2>
            <p className="truncate text-xs text-muted-foreground">{conversation.topic}</p>
          </div>
        </div>
        {bookingExchangeId && <Button variant="outline" size="sm" render={<Link href={`/schedule?exchange=${bookingExchangeId}`} />} nativeButton={false}><CalendarDays data-icon="inline-start" />Book session</Button>}
      </header>

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto bg-muted/20 p-4 md:p-6">
        {messages.length === 0 && <p className="m-auto text-sm text-muted-foreground">No messages yet. Introduce yourself and suggest a time to start.</p>}
        {messages.map((message) => {
          const sentAt = new Date(message.sentAt)
          const day = formatDayLabel(sentAt, now)
          const showDay = day !== lastDay
          lastDay = day
          const mine = message.senderId === me()
          return (
            <div key={message.id} className="flex flex-col gap-4">
              {showDay && <div className="mx-auto flex items-center gap-3 text-xs text-muted-foreground"><Separator className="w-12" /><span>{day}</span><Separator className="w-12" /></div>}
              <div className={`flex max-w-[85%] flex-col gap-1 ${mine ? 'items-end self-end' : 'items-start'}`}>
                <div className={`rounded-2xl px-4 py-3 text-sm break-words ${mine ? 'rounded-br-sm bg-primary text-primary-foreground' : 'rounded-bl-sm border bg-card text-foreground'}`}>
                  <p className="whitespace-pre-wrap">{message.body}</p>
                  {message.resource && (
                    <a href={message.resource.url} target="_blank" rel="noopener noreferrer" className={`mt-3 flex items-center gap-2 rounded-lg p-2 ${mine ? 'bg-primary-foreground/10' : 'bg-muted'}`}>
                      <FileText className="size-4 shrink-0" aria-hidden="true" />
                      <span className="flex min-w-0 flex-col"><span className="truncate text-xs font-medium">{message.resource.label}</span><span className="truncate text-[11px] opacity-70">{message.resource.url}</span></span>
                    </a>
                  )}
                </div>
                <span className="px-1 text-[11px] text-muted-foreground">{formatClock(sentAt)}</span>
              </div>
            </div>
          )
        })}
        <div ref={endRef} />
      </div>

      <div className="flex flex-col gap-2 border-t bg-card p-3 md:p-4">
        {linkOpen && (
          <div className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center">
            <Input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} placeholder="https://..." type="url" aria-label="Link URL" />
            <Input value={linkLabel} onChange={(event) => setLinkLabel(event.target.value)} placeholder="Label (optional)" aria-label="Link label" />
            <div className="flex gap-2">
              <Button onClick={shareLink} disabled={linkUrl.trim().length === 0}>Share</Button>
              <Button variant="ghost" size="icon" onClick={() => setLinkOpen(false)} aria-label="Close link form"><X /></Button>
            </div>
          </div>
        )}
        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
              event.preventDefault()
              if (draft.trim()) send()
            }
          }}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder={`Message ${name}...`}
          className="min-h-14 resize-none border-0 bg-muted/60 shadow-none focus-visible:ring-1"
          aria-label={`Message ${name}`}
        />
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="icon" aria-label="Share a link" aria-pressed={linkOpen} onClick={() => setLinkOpen((open) => !open)}><Link2 /></Button>
          <Button onClick={() => send()} disabled={!draft.trim()}>Send<Send data-icon="inline-end" /></Button>
        </div>
      </div>
    </section>
  )
}

function NoConversations() {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
        <h2 className="font-semibold text-foreground">No conversations yet</h2>
        <p className="max-w-md text-sm text-muted-foreground">You can message someone once they accept an exchange request. Send a request to get started, or check whether anyone has replied.</p>
        <div className="flex gap-2">
          <Button render={<Link href="/matches" />} nativeButton={false}>Find partners</Button>
          <Button variant="outline" render={<Link href="/exchanges" />} nativeButton={false}>View exchanges</Button>
        </div>
      </CardContent>
    </Card>
  )
}

function MessagesSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <PageHeader title="Messages" description="Loading your conversations..." />
      <Skeleton className="h-[650px] w-full" />
    </div>
  )
}
