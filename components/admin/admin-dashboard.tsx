'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity, BadgeCheck, BookOpenCheck, ChevronRight, MoreHorizontal, RefreshCw, Search, ShieldCheck,
  ShieldOff, Star, Trash2, UserPlus, Users, WandSparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { PageHeader } from '@/components/shared/page-header'
import { UserAvatar } from '@/components/shared/user-avatar'
import type { AdminStats } from '@/app/api/admin/stats/route'
import type { AdminUserRow } from '@/app/api/admin/users/route'
import { formatShortDate } from '@/lib/format'

const RANGES = [{ label: '14 days', days: 14 }, { label: '30 days', days: 30 }, { label: '90 days', days: 90 }]
const ACTIVITY_ICON = { signup: UserPlus, exchange: Activity, assessment: BadgeCheck, review: Star } as const

async function api<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error((body as { error?: string }).error ?? `Request failed (${response.status})`)
  return body as T
}

function relative(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.round(hours / 24)
  return days < 30 ? `${days} d ago` : formatShortDate(new Date(iso))
}

export function AdminDashboard() {
  const [days, setDays] = useState(14)
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [statsError, setStatsError] = useState<string | null>(null)

  const loadStats = useCallback(async (range: number) => {
    setStatsError(null)
    try {
      setStats(await api<AdminStats>(`/api/admin/stats?days=${range}`))
    } catch (error) {
      setStatsError(error instanceof Error ? error.message : 'Could not load statistics.')
    }
  }, [])

  useEffect(() => { void loadStats(days) }, [days, loadStats])

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Admin dashboard"
        description="Live numbers from SkillSwap, plus member management."
        actions={<>
          <Button variant="outline" onClick={() => void loadStats(days)}><RefreshCw data-icon="inline-start" />Refresh</Button>
          <Button render={<Link href="/admin/question-generator" />} nativeButton={false}><WandSparkles data-icon="inline-start" />Generate questions</Button>
        </>}
      />

      {statsError && <Card className="border-destructive/40"><CardContent className="p-4 text-sm text-destructive">{statsError}</CardContent></Card>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={Users} label="Members" value={stats?.members} detail={stats ? `+${stats.newMembers30d} in the last 30 days` : undefined} />
        <Metric icon={BookOpenCheck} label="Sessions this month" value={stats?.sessionsThisMonth} detail={stats ? `${stats.completedSessions} completed in total` : undefined} />
        <Metric icon={BadgeCheck} label="Assessment pass rate" value={stats ? (stats.passRate === null ? '—' : `${stats.passRate}%`) : undefined} detail={stats ? `${stats.attempts} attempts` : undefined} />
        <Metric icon={Star} label="Average rating" value={stats ? (stats.averageRating === null ? '—' : stats.averageRating.toFixed(1)) : undefined} detail={stats ? `${stats.reviews} reviews` : undefined} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <div><CardTitle>Platform activity</CardTitle><CardDescription>Sessions held and new members per day.</CardDescription></div>
            <div className="flex gap-1">
              {RANGES.map((range) => <Button key={range.days} variant={days === range.days ? 'secondary' : 'ghost'} size="sm" onClick={() => setDays(range.days)}>{range.label}</Button>)}
            </div>
          </CardHeader>
          <CardContent>{stats ? <ActivityChart daily={stats.daily} /> : <Skeleton className="h-64 rounded-lg" />}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Exchanges</CardTitle><CardDescription>Every swap request on the platform</CardDescription></CardHeader>
          <CardContent className="flex flex-col gap-3">
            {stats ? <>
              <ExchangeRow label="Waiting for a reply" value={stats.exchanges.pending} tone="bg-warning" />
              <ExchangeRow label="Active" value={stats.exchanges.accepted} tone="bg-primary" />
              <ExchangeRow label="Completed" value={stats.exchanges.completed} tone="bg-success" />
              <ExchangeRow label="Declined or cancelled" value={stats.exchanges.other} tone="bg-muted-foreground/40" />
            </> : <Skeleton className="h-40 rounded-lg" />}
          </CardContent>
        </Card>
      </div>

      <UserManagement onChanged={() => void loadStats(days)} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Recent activity</CardTitle><CardDescription>Latest sign-ups, requests, assessments and reviews</CardDescription></CardHeader>
          <CardContent className="flex flex-col gap-1">
            {!stats ? <Skeleton className="h-48 rounded-lg" /> : stats.recent.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nothing has happened yet.</p>
            ) : stats.recent.map((item, index) => {
              const Icon = ACTIVITY_ICON[item.kind]
              return (
                <div key={`${item.at}-${index}`} className="flex items-center gap-3 rounded-lg p-3 hover:bg-muted/60">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"><Icon className="size-4" aria-hidden="true" /></span>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{item.label}</p><p className="truncate text-xs text-muted-foreground">{item.detail}</p></div>
                  <span className="shrink-0 text-xs text-muted-foreground">{relative(item.at)}</span>
                </div>
              )
            })}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Question bank</CardTitle><CardDescription>Questions per skill, and how many are approved</CardDescription></CardHeader>
          <CardContent className="flex flex-col gap-4">
            {!stats ? <Skeleton className="h-48 rounded-lg" /> : stats.questionBank.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No questions in the bank yet.</p>
            ) : stats.questionBank.map((row) => (
              <div key={row.skill} className="flex flex-col gap-2">
                <div className="flex justify-between text-sm"><span>{row.skill}</span><span className="text-muted-foreground">{row.approved}/{row.questions} approved</span></div>
                <Progress value={row.questions ? (row.approved / row.questions) * 100 : 0} aria-label={`${row.skill} approved questions`} />
              </div>
            ))}
            <Button variant="outline" className="mt-2" render={<Link href="/admin/question-generator" />} nativeButton={false}>Manage question bank<ChevronRight data-icon="inline-end" /></Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function Metric({ icon: Icon, label, value, detail }: { icon: typeof Users; label: string; value: number | string | undefined; detail?: string }) {
  return (
    <Card><CardContent className="flex items-start justify-between p-5">
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{label}</p>
        {value === undefined ? <Skeleton className="mt-2 h-8 w-16" /> : <p className="mt-2 font-display text-3xl font-semibold tracking-tight">{value}</p>}
        {detail && <p className="mt-1 text-xs text-muted-foreground">{detail}</p>}
      </div>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"><Icon className="size-5" aria-hidden="true" /></span>
    </CardContent></Card>
  )
}

function ExchangeRow({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className={`size-2.5 rounded-full ${tone}`} aria-hidden="true" />
      <span className="flex-1">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  )
}

function ActivityChart({ daily }: { daily: AdminStats['daily'] }) {
  const max = Math.max(1, ...daily.map((day) => Math.max(day.sessions, day.signups)))
  const every = Math.ceil(daily.length / 7)
  const empty = daily.every((day) => day.sessions === 0 && day.signups === 0)
  return (
    <div>
      <div className="relative flex h-64 items-end gap-1 rounded-lg bg-muted/30 p-4" role="img" aria-label={`Sessions and sign-ups over the last ${daily.length} days`}>
        {empty && <p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">No sessions or sign-ups in this period yet.</p>}
        {daily.map((day, index) => (
          <div key={day.date} className="flex h-full flex-1 flex-col justify-end gap-1" title={`${day.date}: ${day.sessions} sessions, ${day.signups} sign-ups`}>
            <div className="flex flex-1 items-end gap-px">
              <div className="flex-1 rounded-t bg-primary/85" style={{ height: `${(day.sessions / max) * 100}%` }} />
              <div className="flex-1 rounded-t bg-lavender" style={{ height: `${(day.signups / max) * 100}%` }} />
            </div>
            <span className="h-3 text-center text-[10px] text-muted-foreground">{index % every === 0 ? day.date.slice(5) : ''}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-primary" />Sessions</span>
        <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-lavender" />New members</span>
      </div>
    </div>
  )
}

type PendingAction = { kind: 'delete'; user: AdminUserRow } | null

function UserManagement({ onChanged }: { onChanged: () => void }) {
  const [users, setUsers] = useState<AdminUserRow[] | null>(null)
  const [me, setMe] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('all')
  const [busy, setBusy] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingAction>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const data = await api<{ users: AdminUserRow[]; me: string }>('/api/admin/users')
      setUsers(data.users)
      setMe(data.me)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load members.')
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (users ?? []).filter((user) =>
      (role === 'all' || (role === 'suspended' ? user.banned : user.role === role))
      && (!q || `${user.fullName} ${user.email} ${user.college} ${user.city}`.toLowerCase().includes(q)))
  }, [users, query, role])

  const update = async (user: AdminUserRow, change: { role?: 'admin' | 'member'; suspended?: boolean }, success: string) => {
    setBusy(user.id)
    try {
      await api('/api/admin/users', { method: 'PATCH', body: JSON.stringify({ id: user.id, ...change }) })
      toast.success(success)
      await load()
      onChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed')
    } finally {
      setBusy(null)
    }
  }

  const remove = async (user: AdminUserRow) => {
    setBusy(user.id)
    try {
      await api(`/api/admin/users?id=${encodeURIComponent(user.id)}`, { method: 'DELETE' })
      toast.success(`${user.fullName || user.email} was deleted`)
      setPending(null)
      await load()
      onChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div><CardTitle>Members</CardTitle><CardDescription>{users ? `${users.length} accounts` : 'Loading accounts'} · change roles, suspend or remove accounts</CardDescription></div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, email, college" className="pl-9 sm:w-64" aria-label="Search members" />
          </div>
          <Select items={{ all: 'Everyone', admin: 'Admins', member: 'Members', suspended: 'Suspended' }} value={role} onValueChange={(value) => value && setRole(value)}>
            <SelectTrigger className="sm:w-36" aria-label="Filter by role"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Everyone</SelectItem>
              <SelectItem value="admin">Admins</SelectItem>
              <SelectItem value="member">Members</SelectItem>
              <SelectItem value="suspended">Suspended</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {error ? <p className="text-sm text-destructive">{error}</p> : !users ? <Skeleton className="h-40 rounded-lg" /> : shown.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No members match.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {shown.map((user) => (
              <li key={user.id} className="flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap">
                <UserAvatar name={user.fullName || user.email} className="size-9" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    <span className="truncate">{user.fullName || 'No name yet'}</span>
                    {user.id === me && <Badge variant="outline">You</Badge>}
                    {user.role === 'admin' && <Badge className="bg-primary text-primary-foreground">Admin</Badge>}
                    {user.banned && <Badge className="bg-destructive/10 text-destructive">Suspended</Badge>}
                    {!user.onboardingCompleted && <Badge variant="outline" className="text-muted-foreground">Onboarding</Badge>}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}{user.college ? ` · ${user.college}` : ''}</p>
                </div>
                <div className="hidden text-right text-xs text-muted-foreground md:block">
                  <p>{user.teaches} teach · {user.learns} learn</p>
                  <p>Joined {formatShortDate(new Date(user.createdAt))}</p>
                </div>
                {user.id !== me && (
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={`Actions for ${user.fullName || user.email}`} disabled={busy === user.id} />}>
                      <MoreHorizontal />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {user.role === 'admin'
                        ? <DropdownMenuItem onClick={() => void update(user, { role: 'member' }, 'Admin access removed')}><ShieldOff />Remove admin</DropdownMenuItem>
                        : <DropdownMenuItem onClick={() => void update(user, { role: 'admin' }, 'Made an admin')}><ShieldCheck />Make admin</DropdownMenuItem>}
                      {user.banned
                        ? <DropdownMenuItem onClick={() => void update(user, { suspended: false }, 'Account restored')}><ShieldCheck />Restore account</DropdownMenuItem>
                        : <DropdownMenuItem onClick={() => void update(user, { suspended: true }, 'Account suspended')}><ShieldOff />Suspend account</DropdownMenuItem>}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onClick={() => setPending({ kind: 'delete', user })}><Trash2 />Delete account</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      {pending && (
        <Dialog open onOpenChange={(open) => { if (!open) setPending(null) }}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>Delete {pending.user.fullName || pending.user.email}?</DialogTitle>
              <DialogDescription>This permanently removes their account, skills, exchanges, sessions, messages and reviews. It cannot be undone. Suspending is reversible if you are not sure.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPending(null)}>Keep account</Button>
              <Button variant="destructive" disabled={busy === pending.user.id} onClick={() => void remove(pending.user)}><Trash2 data-icon="inline-start" />Delete permanently</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </Card>
  )
}
