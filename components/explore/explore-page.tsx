'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowLeftRight, Filter, MapPin, Search, Send, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { SkillIcon } from '@/components/shared/skill-icon'
import { LevelBadge, VerifiedBadge } from '@/components/shared/status-badges'
import { Rating } from '@/components/shared/rating'
import { UserAvatar } from '@/components/shared/user-avatar'
import { PageHeader } from '@/components/shared/page-header'
import { findLiveExchange, MAX_EXCHANGE_MESSAGE } from '@/lib/data/exchanges'
import { getSkill, PROFICIENCY_LEVELS, SKILLS } from '@/lib/data/skills'
import { actions, currentUser as getCurrentUser, getUser, otherMembers, reviewsFor, useAppState, type AppState } from '@/lib/data/store'
import { formatShortDate } from '@/lib/format'
import type { ProficiencyLevel, SkillId, User } from '@/lib/types'

const levelRank = (level: ProficiencyLevel) => PROFICIENCY_LEVELS.indexOf(level)

// Labels the dropdowns show for their current value (otherwise they show raw values like "all").
const SKILL_ITEMS: Record<string, string> = { all: 'All skills', ...Object.fromEntries(SKILLS.map((skill) => [skill.id, skill.name])) }
const LEVEL_ITEMS: Record<string, string> = { all: 'Any level', ...Object.fromEntries(PROFICIENCY_LEVELS.map((level) => [level, level])) }
const SORT_ITEMS: Record<string, string> = { relevance: 'Relevance', rating: 'Top rated' }

function availabilityText(user: User): string {
  const slots = Object.entries(user.availability.byDay).flatMap(([day, times]) => (times ?? []).map((time) => `${day} ${time}`))
  return slots.length ? slots.slice(0, 3).join(' · ') + (slots.length > 3 ? ` +${slots.length - 3}` : '') : 'Availability not set'
}

function TeacherCard({ teacher, highlight, onView, onRequest }: { teacher: User; highlight: string; onView: () => void; onRequest: () => void }) {
  return (
    <Card className="overflow-hidden transition-shadow hover:shadow-sm">
      <CardContent className="flex h-full flex-col gap-5 p-5">
        <div className="flex items-start justify-between gap-3">
          <button type="button" onClick={onView} className="flex min-w-0 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            <UserAvatar name={teacher.name} className="size-12" />
            <div className="min-w-0">
              <h3 className="truncate font-semibold text-foreground">{teacher.name}</h3>
              <p className="truncate text-sm text-muted-foreground">{teacher.headline || 'SkillSwap member'}</p>
              {(teacher.college || teacher.city) && (
                <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                  <MapPin className="size-3" aria-hidden="true" />
                  {[teacher.college, teacher.city].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
          </button>
          <Badge variant="secondary" className="shrink-0">{teacher.completedSessions} sessions</Badge>
        </div>
        {teacher.bio && <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">{teacher.bio}</p>}
        <div className="flex flex-col gap-2">
          <p className="eyebrow">Teaches</p>
          <div className="flex flex-wrap gap-2">
            {teacher.teaches.map((teaching) => (
              <div key={teaching.skillId} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 ${teaching.skillId === highlight ? 'border-primary/40 bg-secondary' : 'bg-muted/40'}`}>
                <SkillIcon skillId={teaching.skillId} size="sm" />
                <span className="text-sm font-medium">{getSkill(teaching.skillId).name}</span>
                {teaching.verifiedLevels.length > 0
                  ? <VerifiedBadge level={teaching.verifiedLevels.at(-1)} className="hidden sm:inline-flex" />
                  : <span className="text-xs text-muted-foreground">{teaching.selfDeclaredLevel}</span>}
              </div>
            ))}
          </div>
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <div className="flex min-w-0 flex-col gap-1">
            <Rating value={teacher.rating} reviewCount={teacher.reviewCount} />
            <span className="truncate text-xs text-success">{availabilityText(teacher)}</span>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={onView}>View profile</Button>
            <Button size="sm" onClick={onRequest}>Send request</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

interface FilterProps {
  selectedSkill: string
  setSelectedSkill: (value: string) => void
  verifiedOnly: boolean
  setVerifiedOnly: (value: boolean) => void
  level: string
  setLevel: (value: string) => void
}

function FilterPanel({ selectedSkill, setSelectedSkill, verifiedOnly, setVerifiedOnly, level, setLevel }: FilterProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="skill-filter">Skill</Label>
        <Select items={SKILL_ITEMS} value={selectedSkill} onValueChange={(value) => value && setSelectedSkill(value)}>
          <SelectTrigger id="skill-filter"><SelectValue placeholder="All skills" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All skills</SelectItem>
            {SKILLS.map((skill) => <SelectItem key={skill.id} value={skill.id}>{skill.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="level-filter">Teaches at least</Label>
        <Select items={LEVEL_ITEMS} value={level} onValueChange={(value) => value && setLevel(value)}>
          <SelectTrigger id="level-filter"><SelectValue placeholder="Any level" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any level</SelectItem>
            {PROFICIENCY_LEVELS.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <label className="flex cursor-pointer items-center gap-3 rounded-lg border p-3">
        <Checkbox checked={verifiedOnly} onCheckedChange={(checked) => setVerifiedOnly(checked === true)} />
        <span className="flex flex-col gap-0.5"><span className="text-sm font-medium">Verified teachers only</span><span className="text-xs text-muted-foreground">Passed a SkillSwap assessment</span></span>
      </label>
    </div>
  )
}

export function ExplorePage() {
  const params = useSearchParams()
  const { state, ready } = useAppState()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const [selectedSkill, setSelectedSkill] = useState(params.get('skill') ?? 'all')
  const [level, setLevel] = useState('all')
  const [verifiedOnly, setVerifiedOnly] = useState(false)
  const [sort, setSort] = useState('relevance')
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const [viewing, setViewing] = useState<User | null>(null)
  const [requesting, setRequesting] = useState<User | null>(null)

  const teachers = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = otherMembers(state).filter((teacher) => {
      if (teacher.teaches.length === 0) return false
      const skillNames = teacher.teaches.map((item) => getSkill(item.skillId).name.toLowerCase())
      const searchable = `${teacher.name} ${teacher.headline} ${teacher.college} ${teacher.city}`.toLowerCase()
      const matchesQuery = !q || searchable.includes(q) || skillNames.some((name) => name.includes(q))
      const relevant = selectedSkill === 'all' ? teacher.teaches : teacher.teaches.filter((item) => item.skillId === selectedSkill)
      const matchesLevel = level === 'all' || relevant.some((item) => levelRank(item.selfDeclaredLevel) >= levelRank(level as ProficiencyLevel))
      const matchesVerified = !verifiedOnly || relevant.some((item) => item.verifiedLevels.length > 0)
      return matchesQuery && relevant.length > 0 && matchesLevel && matchesVerified
    })
    const score = (user: User) => user.teaches.filter((item) => item.verifiedLevels.length > 0).length * 2 + user.completedSessions + user.rating
    return [...filtered].sort((a, b) => (sort === 'rating' ? b.rating - a.rating || b.reviewCount - a.reviewCount : score(b) - score(a)))
  }, [state, query, selectedSkill, level, verifiedOnly, sort])

  const clearFilters = () => { setSelectedSkill('all'); setLevel('all'); setVerifiedOnly(false); setQuery('') }
  const hasFilters = selectedSkill !== 'all' || level !== 'all' || verifiedOnly || query.length > 0
  const filterProps = { selectedSkill, setSelectedSkill, verifiedOnly, setVerifiedOnly, level, setLevel }
  const memberCount = otherMembers(state).length

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Explore skills"
        description="Browse students who teach what you want to learn, then send them a swap request."
        actions={<Button variant="outline" render={<Link href="/matches" />} nativeButton={false}><ArrowLeftRight data-icon="inline-start" />See your best matches</Button>}
      />
      <Card><CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Label htmlFor="teacher-search" className="sr-only">Search skills or teachers</Label>
          <Input id="teacher-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by skill, name, college or city" className="pl-9" />
        </div>
        <div className="flex gap-2">
          <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
            <SheetTrigger render={<Button variant="outline" className="lg:hidden" />}><Filter data-icon="inline-start" /> Filters</SheetTrigger>
            <SheetContent><SheetHeader><SheetTitle>Filter teachers</SheetTitle></SheetHeader><div className="px-4"><FilterPanel {...filterProps} /></div></SheetContent>
          </Sheet>
          <Select items={SORT_ITEMS} value={sort} onValueChange={(value) => value && setSort(value)}>
            <SelectTrigger className="w-36" aria-label="Sort teachers"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="relevance">Relevance</SelectItem><SelectItem value="rating">Top rated</SelectItem></SelectContent>
          </Select>
        </div>
      </CardContent></Card>
      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <aside className="hidden lg:block"><Card><CardContent className="p-4">
          <div className="mb-4 flex items-center justify-between"><p className="font-medium">Filters</p>{hasFilters && <Button variant="ghost" size="sm" onClick={clearFilters}>Clear</Button>}</div>
          <FilterPanel {...filterProps} />
        </CardContent></Card></aside>
        <section aria-live="polite" className="flex flex-col gap-4">
          {!ready ? (
            <div className="grid gap-4 xl:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground"><span className="font-medium text-foreground">{teachers.length}</span> {teachers.length === 1 ? 'teacher' : 'teachers'} found</p>
                {hasFilters && <Button variant="ghost" size="sm" onClick={clearFilters}><X data-icon="inline-start" /> Clear filters</Button>}
              </div>
              {teachers.length > 0 ? (
                <div className="grid gap-4 xl:grid-cols-2">
                  {teachers.map((teacher) => (
                    <TeacherCard key={teacher.id} teacher={teacher} highlight={selectedSkill} onView={() => setViewing(teacher)} onRequest={() => setRequesting(teacher)} />
                  ))}
                </div>
              ) : (
                <Card><CardContent className="flex flex-col items-center gap-3 py-16 text-center">
                  {memberCount === 0 ? <Users className="size-8 text-muted-foreground" aria-hidden="true" /> : <Search className="size-8 text-muted-foreground" aria-hidden="true" />}
                  <p className="font-medium">{memberCount === 0 ? 'You are one of the first members' : 'No teachers match these filters'}</p>
                  <p className="max-w-sm text-sm text-muted-foreground">{memberCount === 0 ? 'Invite classmates to join. Their skills show up here as soon as they finish onboarding.' : 'Try widening your search or clearing a filter.'}</p>
                  {hasFilters && <Button variant="outline" onClick={clearFilters}>Clear filters</Button>}
                </CardContent></Card>
              )}
            </>
          )}
        </section>
      </div>

      {viewing && <ProfileDialog user={viewing} state={state} onClose={() => setViewing(null)} onRequest={() => { setRequesting(viewing); setViewing(null) }} />}
      {requesting && <ExploreRequestDialog key={requesting.id} teacher={requesting} preferredSkill={selectedSkill} state={state} onClose={() => setRequesting(null)} />}
    </div>
  )
}

function ProfileDialog({ user, state, onClose, onRequest }: { user: User; state: AppState; onClose: () => void; onRequest: () => void }) {
  const reviews = reviewsFor(user.id, state)
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <UserAvatar name={user.name} className="size-14" />
            <div className="min-w-0">
              <DialogTitle>{user.name}</DialogTitle>
              <DialogDescription>{user.headline || 'SkillSwap member'}</DialogDescription>
              <p className="text-xs text-muted-foreground">{[user.college, user.city].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
        </DialogHeader>

        <div className="flex flex-col gap-5 text-sm">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-muted/60 p-3"><p className="text-lg font-semibold">{user.reviewCount ? user.rating.toFixed(1) : '—'}</p><p className="text-xs text-muted-foreground">Rating</p></div>
            <div className="rounded-lg bg-muted/60 p-3"><p className="text-lg font-semibold">{user.reviewCount}</p><p className="text-xs text-muted-foreground">Reviews</p></div>
            <div className="rounded-lg bg-muted/60 p-3"><p className="text-lg font-semibold">{user.completedSessions}</p><p className="text-xs text-muted-foreground">Sessions</p></div>
          </div>

          {user.bio && <p className="leading-relaxed text-muted-foreground">{user.bio}</p>}

          <div className="flex flex-col gap-2">
            <p className="eyebrow">Teaches</p>
            {user.teaches.map((item) => (
              <div key={item.skillId} className="flex items-center justify-between gap-2 rounded-lg border p-2.5">
                <span className="flex items-center gap-2"><SkillIcon skillId={item.skillId} size="sm" /><span className="font-medium">{getSkill(item.skillId).name}</span></span>
                {item.verifiedLevels.length > 0 ? <VerifiedBadge level={item.verifiedLevels.at(-1)} /> : <LevelBadge level={item.selfDeclaredLevel} />}
              </div>
            ))}
          </div>

          {user.learns.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="eyebrow">Wants to learn</p>
              <div className="flex flex-wrap gap-2">{user.learns.map((item) => <Badge key={item.skillId} variant="outline">{getSkill(item.skillId).name} → {item.desiredLevel}</Badge>)}</div>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <p className="eyebrow">Availability</p>
            <p className="text-muted-foreground">{availabilityText(user)}</p>
          </div>

          <div className="flex flex-col gap-3">
            <p className="eyebrow">Reviews</p>
            {reviews.length === 0 ? (
              <p className="text-muted-foreground">No reviews yet. Reviews appear after a completed exchange.</p>
            ) : reviews.map((review) => (
              <div key={review.id} className="flex flex-col gap-1.5 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{getUser(review.reviewer_id)?.name ?? 'A SkillSwap member'}</span>
                  <Rating value={review.rating} />
                </div>
                {review.comment && <p className="text-muted-foreground">{review.comment}</p>}
                <p className="text-xs text-muted-foreground">{review.skill_id ? `${getSkill(review.skill_id as SkillId).name} · ` : ''}{formatShortDate(new Date(review.created_at))}</p>
              </div>
            ))}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button onClick={onRequest}><Send data-icon="inline-start" />Send request</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ExploreRequestDialog({ teacher, preferredSkill, state, onClose }: { teacher: User; preferredSkill: string; state: AppState; onClose: () => void }) {
  const me = getCurrentUser()
  const initialSkill = (teacher.teaches.find((item) => item.skillId === preferredSkill) ?? teacher.teaches[0]).skillId
  const [learnSkillId, setLearnSkillId] = useState<SkillId>(initialSkill)
  // Suggest offering something they want to learn, if you teach it.
  const suggestedOffer = me.teaches.find((item) => teacher.learns.some((goal) => goal.skillId === item.skillId))?.skillId ?? null
  const [offerSkillId, setOfferSkillId] = useState<SkillId | null>(suggestedOffer)
  const [message, setMessage] = useState(
    `Hi ${teacher.name.split(' ')[0]}! I would love to learn ${getSkill(initialSkill).name} from you${suggestedOffer ? ` and can help with ${getSkill(suggestedOffer).name} in return.` : '.'}`,
  )
  const teaching = teacher.teaches.find((item) => item.skillId === learnSkillId)
  const offered = offerSkillId ? me.teaches.find((item) => item.skillId === offerSkillId) : undefined
  const existing = findLiveExchange(state.exchanges, me.id, teacher.id, learnSkillId)

  const submit = () => {
    if (!teaching) return
    const result = actions.sendRequest({
      respondentId: teacher.id,
      learnSkillId,
      learnLevel: teaching.verifiedLevels.at(-1) ?? teaching.selfDeclaredLevel,
      offerSkillId: offered ? offered.skillId : null,
      offerLevel: offered ? offered.selfDeclaredLevel : null,
      message,
    })
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Request sent', { description: `${teacher.name} will see it in Exchanges.` })
    onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Swap request to {teacher.name}</DialogTitle>
          <DialogDescription>Pick what you want to learn and what you can teach back.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label>You want to learn</Label>
            <div className="flex flex-wrap gap-2">
              {teacher.teaches.map((item) => (
                <Button key={item.skillId} type="button" size="sm" variant={learnSkillId === item.skillId ? 'secondary' : 'outline'} aria-pressed={learnSkillId === item.skillId} onClick={() => setLearnSkillId(item.skillId)}>
                  {getSkill(item.skillId).name}
                </Button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label>You can teach in return</Label>
            <div className="flex flex-wrap gap-2">
              {me.teaches.map((item) => (
                <Button key={item.skillId} type="button" size="sm" variant={offerSkillId === item.skillId ? 'secondary' : 'outline'} aria-pressed={offerSkillId === item.skillId} onClick={() => setOfferSkillId(item.skillId)}>
                  {getSkill(item.skillId).name} · {item.selfDeclaredLevel}
                </Button>
              ))}
              <Button type="button" size="sm" variant={offerSkillId === null ? 'secondary' : 'outline'} aria-pressed={offerSkillId === null} onClick={() => setOfferSkillId(null)}>Nothing (one-way)</Button>
            </div>
            {me.teaches.length === 0 && <p className="text-xs text-muted-foreground">Add skills you teach on <Link href="/my-skills" className="underline">My skills</Link> to offer a swap.</p>}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="explore-request-message">Message</Label>
            <Textarea id="explore-request-message" value={message} onChange={(event) => setMessage(event.target.value)} rows={4} maxLength={MAX_EXCHANGE_MESSAGE} />
            <span className="self-end text-xs text-muted-foreground">{message.length} / {MAX_EXCHANGE_MESSAGE}</span>
          </div>
          {existing && <p className="text-sm text-warning-foreground" role="status">You already have an open {getSkill(learnSkillId).name} request with {teacher.name}.</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit}><Send data-icon="inline-start" />Send request</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
