
'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock3,
  GraduationCap,
  MessageSquare,
  Plus,
  Star,
  UsersRound,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { PageHeader } from '@/components/shared/page-header'
import { SkillIcon } from '@/components/shared/skill-icon'
import { StatCard } from '@/components/shared/stat-card'
import { UserAvatar } from '@/components/shared/user-avatar'
import { getFirstName } from '@/lib/format'
import { SKILLS } from '@/lib/data/skills'
import { createClient } from '@/lib/supabase/client'
import type { SkillId } from '@/lib/types'

type UserSkill = {
  id: string
  skill_id: string
  skill_type: 'teach' | 'learn'
  proficiency_level: string | null
  desired_level: string | null
}

type UserProfile = {
  full_name: string | null
  city: string | null
  college: string | null
}

const LEARNING = [
  { id: 'ml' as const, name: 'Machine Learning', teacher: 'Ananya Reddy', progress: 38, next: 'Thu, 7:00 PM' },
  { id: 'dsa' as const, name: 'Data Structures', teacher: 'Rohan Mehta', progress: 64, next: 'Sat, 6:30 PM' },
]

const TEACHING = [
  { id: 'java' as const, name: 'Java', learners: 4, next: 'Tue, 8:00 PM' },
  { id: 'dbms' as const, name: 'DBMS', learners: 2, next: 'Fri, 7:30 PM' },
]

const TEACHERS = [
  { name: 'Ananya Reddy', headline: 'ML researcher · IIIT Hyderabad', skill: 'Machine Learning', id: 'ml' as const, rating: 4.9, match: 94 },
  { name: 'Rohan Mehta', headline: 'SDE Intern · Pune', skill: 'Data Structures', id: 'dsa' as const, rating: 4.8, match: 89 },
  { name: 'Sneha Kulkarni', headline: 'Data Analyst · Mumbai', skill: 'DBMS', id: 'dbms' as const, rating: 4.7, match: 82 },
]

export function DashboardOverview() {
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [skills, setSkills] = useState<UserSkill[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchDashboardData = async () => {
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
            .select('full_name, city, college')
            .eq('id', user.id)
            .single(),

          supabase
            .from('user_skills')
            .select('id, skill_id, skill_type, proficiency_level, desired_level')
            .eq('user_id', user.id),
        ])

        if (profileError) throw profileError
        if (skillsError) throw skillsError

        setProfile(profileData)
        setSkills((skillsData ?? []) as UserSkill[])
      } catch (error) {
        console.error('Dashboard loading error:', error)
        toast.error('Could not load your dashboard data.')
      } finally {
        setLoading(false)
      }
    }

    void fetchDashboardData()
  }, [])

  const showToast = (message: string) => toast.success(message)

  const teachingSkills = skills.filter(
    (skill) => skill.skill_type === 'teach'
  )

  const learningSkills = skills.filter(
    (skill) => skill.skill_type === 'learn'
  )

  const getSkillName = (id: string) =>
    SKILLS.find((skill) => skill.id === id)?.name ?? id

  const getValidSkillId = (id: string) =>
    SKILLS.some((skill) => skill.id === id) ? id as SkillId : null

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={
          loading
            ? 'Loading dashboard...'
            : `Good morning, ${getFirstName(profile?.full_name || 'User')}`
        }
        description="Here is what is happening across your learning and teaching exchanges."
        actions={
          <>
            <Button variant="outline" render={<Link href="/explore" />} nativeButton={false}>
              Find a skill
            </Button>
            <Button render={<Link href="/my-skills" />} nativeButton={false}>
              <Plus data-icon="inline-start" />
              Add a skill
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Skills learning"
          value={loading ? '—' : String(learningSkills.length)}
          hint="Your selected learning skills"
          icon={BookOpen}
        />
        <StatCard
          label="Skills teaching"
          value={loading ? '—' : String(teachingSkills.length)}
          hint="Your selected teaching skills"
          icon={GraduationCap}
        />
        <StatCard
          label="Verified levels"
          value="—"
          hint="Verification data not connected"
          icon={CheckCircle2}
        />
        <StatCard
          label="Completed sessions"
          value="—"
          hint="Session data not connected"
          icon={UsersRound}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.7fr)]">
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-4">
            <div>
              <CardTitle>Skills you are learning</CardTitle>
              <CardDescription>Your selected learning skills.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" render={<Link href="/my-skills" />} nativeButton={false}>
              View all
              <ArrowRight data-icon="inline-end" />
            </Button>
          </CardHeader>

          <CardContent className="flex flex-col gap-5">
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading your skills...</p>
            ) : learningSkills.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                You haven't selected any skills to learn yet.
              </p>
            ) : (
              learningSkills.map((item) => {
                const skillId = getValidSkillId(item.skill_id)
                if (!skillId) return null

                return (
                  <div key={item.id} className="flex items-center gap-3 rounded-lg border p-3">
                    <SkillIcon skillId={skillId} />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="font-medium">
                        {getSkillName(item.skill_id)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Current level: {item.proficiency_level ?? 'Not specified'}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Goal: {item.desired_level ?? 'Not specified'}
                      </span>
                    </div>
                    <Badge variant="secondary">Learning</Badge>
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Upcoming sessions</CardTitle>
            <CardDescription>Your next exchange sessions.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="rounded-lg border bg-muted/40 p-3">
              <div className="flex items-start gap-3">
                <div className="flex size-10 flex-col items-center justify-center rounded-md bg-primary text-primary-foreground">
                  <span className="text-[10px] font-medium uppercase">Thu</span>
                  <span className="text-lg font-semibold leading-none">16</span>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="font-medium">Machine Learning</span>
                  <span className="text-xs text-muted-foreground">with Ananya Reddy</span>
                  <span className="mt-1 flex items-center gap-1 text-xs text-primary">
                    <Clock3 className="size-3.5" />7:00 PM – 8:00 PM
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-lg border p-3">
              <div className="flex size-10 flex-col items-center justify-center rounded-md bg-secondary text-primary">
                <span className="text-[10px] font-medium uppercase">Sat</span>
                <span className="text-lg font-semibold leading-none">18</span>
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="font-medium">Data Structures</span>
                <span className="text-xs text-muted-foreground">with Rohan Mehta</span>
                <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock3 className="size-3.5" />6:30 PM – 7:30 PM
                </span>
              </div>
            </div>

            <Button variant="outline" render={<Link href="/schedule" />} nativeButton={false}>
              Manage schedule
              <ArrowRight data-icon="inline-end" />
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.7fr)]">
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-4">
            <div>
              <CardTitle>Recommended teachers</CardTitle>
              <CardDescription>Strong matches for your learning goals.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" render={<Link href="/matches" />} nativeButton={false}>
              See matches
              <ArrowRight data-icon="inline-end" />
            </Button>
          </CardHeader>

          <CardContent className="grid gap-3 md:grid-cols-3">
            {TEACHERS.map((teacher) => (
              <div key={teacher.name} className="flex flex-col gap-3 rounded-xl border p-4">
                <div className="flex items-start justify-between">
                  <UserAvatar name={teacher.name} />
                  <Badge variant="secondary">{teacher.match}% match</Badge>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-medium">{teacher.name}</span>
                  <span className="line-clamp-1 text-xs text-muted-foreground">
                    {teacher.headline}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1">
                    <Star className="size-3.5 fill-warning text-warning" />
                    {teacher.rating}
                  </span>
                  <span className="text-muted-foreground">{teacher.skill}</span>
                </div>
                <Button size="sm" onClick={() => showToast(`Request sent to ${teacher.name}`)}>
                  Send request
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Skills you teach</CardTitle>
            <CardDescription>Your saved teaching skills.</CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-1">
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading...</p>
            ) : teachingSkills.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                You haven't selected any skills to teach yet.
              </p>
            ) : (
              teachingSkills.map((item) => {
                const skillId = getValidSkillId(item.skill_id)
                if (!skillId) return null

                return (
                  <div key={item.id} className="flex items-center gap-3 rounded-lg p-2 hover:bg-muted">
                    <SkillIcon skillId={skillId} size="sm" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="text-sm font-medium">
                        {getSkillName(item.skill_id)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {item.proficiency_level ?? 'Level not specified'}
                      </span>
                    </div>
                  </div>
                )
              })
            )}

            <Separator className="my-3" />
            <Link href="/verification" className="flex items-center justify-between rounded-lg p-2 text-sm font-medium text-primary hover:bg-secondary">
              Review verification
              <ArrowRight className="size-4" />
            </Link>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-4">
          <div>
            <CardTitle>Recent activity</CardTitle>
            <CardDescription>Your latest SkillSwap updates.</CardDescription>
          </div>
          <Button variant="ghost" size="sm" render={<Link href="/messages" />} nativeButton={false}>
            Messages
            <MessageSquare data-icon="inline-end" />
          </Button>
        </CardHeader>

        <CardContent className="grid gap-4 md:grid-cols-3">
          <div className="flex gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-success/10 text-success">
              <CheckCircle2 className="size-4" />
            </span>
            <div>
              <p className="text-sm">Your dashboard is now connected to your saved profile and skills.</p>
              <p className="mt-1 text-xs text-muted-foreground">Profile data</p>
            </div>
          </div>

          <div className="flex gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
              <MessageSquare className="size-4" />
            </span>
            <div>
              <p className="text-sm">Messaging activity will appear here when implemented.</p>
              <p className="mt-1 text-xs text-muted-foreground">Messages</p>
            </div>
          </div>

          <div className="flex gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning-foreground">
              <Clock3 className="size-4" />
            </span>
            <div>
              <p className="text-sm">Your exchange activity will appear here when sessions are implemented.</p>
              <p className="mt-1 text-xs text-muted-foreground">Sessions</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
