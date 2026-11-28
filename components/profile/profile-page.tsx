
'use client'

import { useEffect, useState } from 'react'
import {
  CalendarDays,
  Check,
  Edit3,
  MapPin,
  Save,
  Star,
  UserRound,
} from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { PageHeader } from '@/components/shared/page-header'
import { SkillIcon } from '@/components/shared/skill-icon'
import { SKILLS } from '@/lib/data/skills'
import { createClient } from '@/lib/supabase/client'
import type { SkillId, TimeOfDay, Weekday } from '@/lib/types'

type AvailabilityByDay = Partial<Record<Weekday, TimeOfDay[]>>

type Profile = {
  full_name: string | null
  city: string | null
  college: string | null
  headline: string | null
  bio: string | null
  availability: {
    byDay?: AvailabilityByDay
  } | null
}

type UserSkill = {
  id: string
  skill_id: string
  skill_type: 'teach' | 'learn'
  proficiency_level: string | null
  desired_level: string | null
}

export function ProfilePage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)

  const [fullName, setFullName] = useState('')
  const [city, setCity] = useState('')
  const [college, setCollege] = useState('')
  const [headline, setHeadline] = useState('')
  const [bio, setBio] = useState('')

  const [skills, setSkills] = useState<UserSkill[]>([])
  const [availabilityByDay, setAvailabilityByDay] =
    useState<AvailabilityByDay>({})

  const days: Weekday[] = [
    'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun',
  ]

  const times: TimeOfDay[] = [
    'Morning', 'Afternoon', 'Evening',
  ]

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const supabase = createClient()

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser()

        if (authError || !user) {
          window.location.href = '/login'
          return
        }

        const [
          { data: profileData, error: profileError },
          { data: skillsData, error: skillsError },
        ] = await Promise.all([
          supabase
            .from('profiles')
            .select('full_name, city, college, headline, bio, availability')
            .eq('id', user.id)
            .single(),

          supabase
            .from('user_skills')
            .select('id, skill_id, skill_type, proficiency_level, desired_level')
            .eq('user_id', user.id),
        ])

        if (profileError) throw profileError
        if (skillsError) throw skillsError

        const profile = profileData as Profile

        setFullName(profile.full_name ?? '')
        setCity(profile.city ?? '')
        setCollege(profile.college ?? '')
        setHeadline(profile.headline ?? '')
        setBio(profile.bio ?? '')

        setAvailabilityByDay(profile.availability?.byDay ?? {})
        setSkills((skillsData ?? []) as UserSkill[])
      } catch (error) {
        console.error('Profile loading error:', error)
        toast.error('Could not load your profile.')
      } finally {
        setLoading(false)
      }
    }

    void fetchProfile()
  }, [])

  const toggleAvailabilityTime = (
    day: Weekday,
    time: TimeOfDay
  ) => {
    setAvailabilityByDay((current) => {
      const dayTimes = current[day] ?? []

      return {
        ...current,
        [day]: dayTimes.includes(time)
          ? dayTimes.filter((item) => item !== time)
          : [...dayTimes, time],
      }
    })
  }

  const save = async () => {
    setSaving(true)

    try {
      const supabase = createClient()

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser()

      if (authError || !user) {
        throw new Error('Please log in again.')
      }

      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          city: city.trim(),
          college: college.trim(),
          headline: headline.trim(),
          bio: bio.trim(),
          availability: {
            byDay: availabilityByDay,
          },
        })
        .eq('id', user.id)

      if (error) throw error

      setEditing(false)

      toast.success('Profile updated successfully!')
    } catch (error) {
      console.error('Profile update error:', error)

      toast.error(
        error instanceof Error
          ? error.message
          : 'Could not update your profile.'
      )
    } finally {
      setSaving(false)
    }
  }

  const getInitials = (name: string) =>
    name
      .trim()
      .split(/\s+/)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'U'

  const getSkillName = (id: string) =>
    SKILLS.find((skill) => skill.id === id)?.name ?? id

  const getValidSkillId = (id: string) =>
    SKILLS.some((skill) => skill.id === id)
      ? id as SkillId
      : null

  const teachingSkills = skills.filter(
    (skill) => skill.skill_type === 'teach'
  )

  const learningSkills = skills.filter(
    (skill) => skill.skill_type === 'learn'
  )

  if (loading) {
    return (
      <div className="py-10 text-center text-sm text-muted-foreground">
        Loading your profile...
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="My profile"
        description="This is how potential learning partners see you."
        actions={
          editing ? (
            <Button onClick={save} disabled={saving}>
              <Save data-icon="inline-start" />
              {saving ? 'Saving...' : 'Save changes'}
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={() => setEditing(true)}
            >
              <Edit3 data-icon="inline-start" />
              Edit profile
            </Button>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardContent className="flex flex-col gap-5 p-6 sm:flex-row sm:items-start">
              <Avatar className="size-24 shrink-0">
                <AvatarFallback className="bg-secondary text-2xl font-semibold text-primary">
                  {getInitials(fullName)}
                </AvatarFallback>
              </Avatar>

              <div className="flex flex-1 flex-col gap-3">
                {editing ? (
                  <>
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="profile-name">Full name</Label>
                      <Input
                        id="profile-name"
                        value={fullName}
                        onChange={(event) => setFullName(event.target.value)}
                      />
                    </div>

                    <div className="flex flex-col gap-2">
                      <Label htmlFor="profile-headline">Headline</Label>
                      <Input
                        id="profile-headline"
                        value={headline}
                        onChange={(event) => setHeadline(event.target.value)}
                        placeholder="e.g. Computer Science Student"
                      />
                    </div>
                  </>
                ) : (
                  <div>
                    <h2 className="text-2xl font-semibold">
                      {fullName || 'Your name'}
                    </h2>
                    <p className="text-muted-foreground">
                      {headline || 'Add a headline to your profile'}
                    </p>
                  </div>
                )}

                {editing ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="profile-city">City</Label>
                      <Input
                        id="profile-city"
                        value={city}
                        onChange={(event) => setCity(event.target.value)}
                      />
                    </div>

                    <div className="flex flex-col gap-2">
                      <Label htmlFor="profile-college">College</Label>
                      <Input
                        id="profile-college"
                        value={college}
                        onChange={(event) => setCollege(event.target.value)}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                    {city && (
                      <span className="flex items-center gap-1">
                        <MapPin className="size-4" />
                        {city}
                      </span>
                    )}

                    {college && (
                      <span className="flex items-center gap-1">
                        <UserRound className="size-4" />
                        {college}
                      </span>
                    )}
                  </div>
                )}

                {editing ? (
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="profile-bio">About you</Label>
                    <Textarea
                      id="profile-bio"
                      value={bio}
                      onChange={(event) => setBio(event.target.value)}
                      rows={4}
                      placeholder="Tell others about yourself..."
                    />
                  </div>
                ) : (
                  <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
                    {bio || 'No bio added yet.'}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Skills offered</CardTitle>
            </CardHeader>

            <CardContent className="grid gap-3 sm:grid-cols-2">
              {teachingSkills.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  You haven't added any teaching skills yet.
                </p>
              ) : (
                teachingSkills.map((item) => {
                  const skillId = getValidSkillId(item.skill_id)
                  if (!skillId) return null

                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-lg border p-3"
                    >
                      <div className="flex items-center gap-3">
                        <SkillIcon skillId={skillId} size="sm" />
                        <span className="font-medium">
                          {getSkillName(item.skill_id)}
                        </span>
                      </div>

                      <Badge variant="secondary">
                        {item.proficiency_level ?? 'Level not specified'}
                      </Badge>
                    </div>
                  )
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Skills wanted</CardTitle>
            </CardHeader>

            <CardContent className="grid gap-3 sm:grid-cols-2">
              {learningSkills.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  You haven't added any learning skills yet.
                </p>
              ) : (
                learningSkills.map((item) => {
                  const skillId = getValidSkillId(item.skill_id)
                  if (!skillId) return null

                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-lg border p-3"
                    >
                      <div className="flex items-center gap-3">
                        <SkillIcon skillId={skillId} size="sm" />
                        <span className="font-medium">
                          {getSkillName(item.skill_id)}
                        </span>
                      </div>

                      <Badge variant="secondary">
                        {item.proficiency_level ?? 'Beginner'} → {item.desired_level ?? 'Not specified'}
                      </Badge>
                    </div>
                  )
                })
              )}
            </CardContent>
          </Card>
        </div>

        <aside className="flex flex-col gap-6">
          <Card>
            <CardContent className="flex flex-col gap-4 p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">
                  Teaching rating
                </span>
                <span className="flex items-center gap-1 font-semibold">
                  <Star className="size-4 text-muted-foreground" />
                  —
                </span>
              </div>

              <Separator />

              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">
                  Learner reviews
                </span>
                <span className="font-semibold">—</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">
                  Completed exchanges
                </span>
                <span className="font-semibold">—</span>
              </div>

              <p className="text-xs text-muted-foreground">
                Ratings and exchange statistics will appear when those features are connected.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Availability</CardTitle>
            </CardHeader>

            <CardContent className="flex flex-col gap-4">
              {editing ? (
                <div className="flex flex-col gap-3">
                  <Label>Choose times for each day</Label>

                  {days.map((day) => (
                    <div
                      key={day}
                      className="flex flex-col gap-2 rounded-lg border p-3"
                    >
                      <span className="text-sm font-medium">{day}</span>

                      <div className="flex flex-wrap gap-2">
                        {times.map((time) => {
                          const selected =
                            availabilityByDay[day]?.includes(time) ?? false

                          return (
                            <Button
                              key={time}
                              type="button"
                              size="sm"
                              variant={selected ? 'secondary' : 'outline'}
                              aria-pressed={selected}
                              onClick={() => toggleAvailabilityTime(day, time)}
                            >
                              {time}
                            </Button>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-2">
                    {days
                      .filter(
                        (day) => (availabilityByDay[day]?.length ?? 0) > 0
                      )
                      .map((day) => (
                        <div
                          key={day}
                          className="flex items-start justify-between gap-2 text-sm"
                        >
                          <span className="font-medium">{day}</span>
                          <span className="text-right text-muted-foreground">
                            {availabilityByDay[day]?.join(' · ')}
                          </span>
                        </div>
                      ))}

                    {days.every(
                      (day) => (availabilityByDay[day]?.length ?? 0) === 0
                    ) && (
                      <p className="text-sm text-muted-foreground">
                        No availability selected yet.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-sm text-success">
                    <Check className="size-4" />
                    Open to new exchanges
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  )
}
