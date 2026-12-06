
'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { BookOpen, Check, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Progress } from '@/components/ui/progress'
import { PageHeader } from '@/components/shared/page-header'
import { SkillIcon } from '@/components/shared/skill-icon'
import { LevelBadge, VerifiedBadge } from '@/components/shared/status-badges'
import { SKILLS, PROFICIENCY_LEVELS } from '@/lib/data/skills'
import { currentUser, useAppState } from '@/lib/data/store'
import type { ProficiencyLevel } from '@/lib/types'

type SkillRow = {
  id: string
  skill_id: string
  skill_type: 'teach' | 'learn'
  proficiency_level: string | null
  desired_level: string | null
}

type SkillItem = {
  id: string
  skillId: string
  level: ProficiencyLevel
}

function isValidLevel(value: string | null): value is ProficiencyLevel {
  return PROFICIENCY_LEVELS.includes(value as ProficiencyLevel)
}

function getSkillName(skillId: string) {
  return SKILLS.find((skill) => skill.id === skillId)?.name ?? skillId
}

function SkillPicker({
  mode,
  existingSkills,
  initialSkillId = '',
  initialLevel = 'Beginner',
  onSave,
  editing = false,
}: {
  mode: 'teach' | 'learn'
  existingSkills: string[]
  initialSkillId?: string
  initialLevel?: ProficiencyLevel
  onSave: (skillId: string, level: ProficiencyLevel) => Promise<void>
  editing?: boolean
}) {
  const [skillId, setSkillId] = useState(initialSkillId)
  const [level, setLevel] = useState<ProficiencyLevel>(initialLevel)
  const [saving, setSaving] = useState(false)

  const availableSkills = SKILLS.filter(
    (skill) => editing || !existingSkills.includes(skill.id)
  )

  const handleSave = async () => {
    if (!skillId) return

    setSaving(true)
    try {
      await onSave(skillId, level)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {!editing && (
        <Select
          value={skillId}
          onValueChange={(value) => value && setSkillId(value)}
        >
          <SelectTrigger>
            <SelectValue placeholder="Choose a skill" />
          </SelectTrigger>
          <SelectContent>
            {availableSkills.map((skill) => (
              <SelectItem key={skill.id} value={skill.id}>
                {skill.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium">
          {mode === 'teach' ? 'Your proficiency level' : 'Desired learning level'}
        </label>

        <Select
          value={level}
          onValueChange={(value) => value && setLevel(value as ProficiencyLevel)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PROFICIENCY_LEVELS.map((item) => (
              <SelectItem key={item} value={item}>
                {item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Button
        disabled={!skillId || saving}
        onClick={handleSave}
      >
        {saving ? 'Saving...' : editing ? 'Save changes' : 'Add skill'}
      </Button>
    </div>
  )
}

function SkillEditorDialog({
  mode,
  existingSkills,
  item,
  onSave,
}: {
  mode: 'teach' | 'learn'
  existingSkills: string[]
  item?: SkillItem
  onSave: (skillId: string, level: ProficiencyLevel) => Promise<void>
}) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          item ? (
            <Button variant="ghost" size="icon" aria-label={`Edit ${getSkillName(item.skillId)}`}>
              <Pencil />
            </Button>
          ) : (
            <Button variant="outline" size="sm">
              <Plus data-icon="inline-start" /> Add skill
            </Button>
          )
        }
      />

      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {item
              ? `Edit ${getSkillName(item.skillId)}`
              : mode === 'teach'
                ? 'Add a skill you can teach'
                : 'Add a skill you want to learn'}
          </DialogTitle>
        </DialogHeader>

        <SkillPicker
          mode={mode}
          existingSkills={existingSkills}
          initialSkillId={item?.skillId}
          initialLevel={item?.level ?? 'Beginner'}
          editing={!!item}
          onSave={async (skillId, level) => {
            await onSave(skillId, level)
            setOpen(false)
          }}
        />

        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function TeachCard({
  item,
  existingSkills,
  onEdit,
  onRemove,
}: {
  item: SkillItem
  existingSkills: string[]
  onEdit: (skillId: string, level: ProficiencyLevel) => Promise<void>
  onRemove: () => void
}) {
  // Verified levels come from the verifications table (loaded by the app store).
  const { ready } = useAppState()
  const verifiedLevels: ProficiencyLevel[] = ready
    ? (currentUser().teaches.find((t) => t.skillId === item.skillId)?.verifiedLevels ?? [])
    : []
  const score = Math.round((verifiedLevels.length / PROFICIENCY_LEVELS.length) * 100)

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <SkillIcon skillId={item.skillId as never} />
            <div>
              <h3 className="font-medium">{getSkillName(item.skillId)}</h3>
              <p className="text-sm text-muted-foreground">
                Self-declared: {item.level}
              </p>
            </div>
          </div>

          <div className="flex gap-1">
            <SkillEditorDialog
              mode="teach"
              existingSkills={existingSkills}
              item={item}
              onSave={onEdit}
            />

            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remove ${getSkillName(item.skillId)}`}
              onClick={onRemove}
            >
              <Trash2 />
            </Button>
          </div>
        </div>

        <Separator />

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Verified teaching levels
            </span>
            <span className="text-xs text-muted-foreground">
              {verifiedLevels.length}/3
            </span>
          </div>

          <Progress value={score} aria-label="Verification progress" />

          <div className="flex flex-wrap gap-2">
            {PROFICIENCY_LEVELS.map((level) => (
              <VerifiedBadge
                key={level}
                level={level}
                verified={verifiedLevels.includes(level)}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-muted/50 p-3">
          <span className="text-sm text-muted-foreground">
            Verification
          </span>
          {verifiedLevels.length > 0 ? (
            <Badge variant="outline" className="border-success/40 text-success">
              Verified: {verifiedLevels.join(', ')}
            </Badge>
          ) : (
            <a href="/assessments" className="text-sm font-medium text-primary hover:underline">
              Take an assessment
            </a>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function LearnCard({
  item,
  existingSkills,
  onEdit,
  onRemove,
}: {
  item: SkillItem
  existingSkills: string[]
  onEdit: (skillId: string, level: ProficiencyLevel) => Promise<void>
  onRemove: () => void
}) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between gap-3 p-5">
        <div className="flex items-center gap-3">
          <SkillIcon skillId={item.skillId as never} />
          <div>
            <h3 className="font-medium">{getSkillName(item.skillId)}</h3>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-sm text-muted-foreground">
                Learning level:
              </span>
              <LevelBadge level={item.level} />
            </div>
          </div>
        </div>

        <div className="flex gap-1">
          <SkillEditorDialog
            mode="learn"
            existingSkills={existingSkills}
            item={item}
            onSave={onEdit}
          />

          <Button
            variant="ghost"
            size="icon"
            aria-label={`Remove ${getSkillName(item.skillId)}`}
            onClick={onRemove}
          >
            <Trash2 />
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

export function MySkillsPage() {
  const router = useRouter()

  const [teaches, setTeaches] = useState<SkillItem[]>([])
  const [learns, setLearns] = useState<SkillItem[]>([])
  const [loading, setLoading] = useState(true)

  const loadSkills = useCallback(async () => {
    const supabase = createClient()

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      router.replace('/login')
      return
    }

    const { data, error } = await supabase
      .from('user_skills')
      .select('id, skill_id, skill_type, proficiency_level, desired_level')
      .eq('user_id', user.id)

    if (error) {
      toast.error('Could not load your skills', {
        description: error.message,
      })
      setLoading(false)
      return
    }

    const rows = (data ?? []) as SkillRow[]

    setTeaches(
      rows
        .filter((item) => item.skill_type === 'teach')
        .map((item) => ({
          id: item.id,
          skillId: item.skill_id,
          level: isValidLevel(item.proficiency_level)
            ? item.proficiency_level
            : 'Beginner',
        }))
    )

    setLearns(
      rows
        .filter((item) => item.skill_type === 'learn')
        .map((item) => ({
          id: item.id,
          skillId: item.skill_id,
          level: isValidLevel(item.desired_level)
            ? item.desired_level
            : 'Beginner',
        }))
    )

    setLoading(false)
  }, [router])

  useEffect(() => {
    loadSkills()
  }, [loadSkills])

  const addSkill = async (
    mode: 'teach' | 'learn',
    skillId: string,
    level: ProficiencyLevel
  ) => {
    const current = mode === 'teach' ? teaches : learns

    if (current.some((item) => item.skillId === skillId)) {
      toast.error('That skill is already in your list')
      return
    }

    const supabase = createClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      router.replace('/login')
      return
    }

    const { error } = await supabase.from('user_skills').insert({
      user_id: user.id,
      skill_id: skillId,
      skill_type: mode,
      ...(mode === 'teach'
        ? { proficiency_level: level }
        : { desired_level: level }),
    })

    if (error) {
      toast.error('Could not add skill', {
        description: error.message,
      })
      return
    }

    toast.success(mode === 'teach' ? 'Teaching skill added' : 'Learning goal added')
    await loadSkills()
  }

  const editSkill = async (
    mode: 'teach' | 'learn',
    skillId: string,
    level: ProficiencyLevel
  ) => {
    const item = (mode === 'teach' ? teaches : learns).find(
      (entry) => entry.skillId === skillId
    )

    if (!item) return

    const supabase = createClient()

    const { error } = await supabase
      .from('user_skills')
      .update(
        mode === 'teach'
          ? { proficiency_level: level }
          : { desired_level: level }
      )
      .eq('id', item.id)

    if (error) {
      toast.error('Could not update skill', {
        description: error.message,
      })
      throw error
    }

    toast.success('Skill updated successfully')
    await loadSkills()
  }

  const removeSkill = async (mode: 'teach' | 'learn', item: SkillItem) => {
    const supabase = createClient()

    const { error } = await supabase
      .from('user_skills')
      .delete()
      .eq('id', item.id)

    if (error) {
      toast.error('Could not remove skill', {
        description: error.message,
      })
      return
    }

    if (mode === 'teach') {
      setTeaches((previous) => previous.filter((entry) => entry.id !== item.id))
    } else {
      setLearns((previous) => previous.filter((entry) => entry.id !== item.id))
    }

    toast.success('Skill removed successfully')
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-8">
        <PageHeader
          title="My skills"
          description="Keep your teaching strengths and learning goals up to date."
        />
        <p className="text-sm text-muted-foreground">Loading your skills...</p>
      </div>
    )
  }

  const teachIds = teaches.map((item) => item.skillId)
  const learnIds = learns.map((item) => item.skillId)

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="My skills"
        description="Keep your teaching strengths and learning goals up to date."
      />

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Skills I can teach</h2>
            <p className="text-sm text-muted-foreground">
              Verification unlocks teaching eligibility level by level.
            </p>
          </div>

          <SkillEditorDialog
            mode="teach"
            existingSkills={teachIds}
            onSave={(id, level) => addSkill('teach', id, level)}
          />
        </div>

        {teaches.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-center text-sm text-muted-foreground">
              You haven't added any teaching skills yet.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {teaches.map((item) => (
              <TeachCard
                key={item.id}
                item={item}
                existingSkills={teachIds}
                onEdit={(id, level) => editSkill('teach', id, level)}
                onRemove={() => removeSkill('teach', item)}
              />
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Skills I want to learn</h2>
            <p className="text-sm text-muted-foreground">
              Tell us where you are headed so we can improve your matches.
            </p>
          </div>

          <SkillEditorDialog
            mode="learn"
            existingSkills={learnIds}
            onSave={(id, level) => addSkill('learn', id, level)}
          />
        </div>

        {learns.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-center text-sm text-muted-foreground">
              You haven't added any learning goals yet.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {learns.map((item) => (
              <LearnCard
                key={item.id}
                item={item}
                existingSkills={learnIds}
                onEdit={(id, level) => editSkill('learn', id, level)}
                onRemove={() => removeSkill('learn', item)}
              />
            ))}
          </div>
        )}
      </section>

      <Card className="border-primary/20 bg-secondary/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpen className="size-5 text-primary" />
            Skill profile tip
          </CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
          <p>
            Profiles with at least one teaching skill and one learning goal
            receive more relevant matches.
          </p>

          {teaches.length > 0 && learns.length > 0 ? (
            <p className="flex items-center gap-2 text-success">
              <Check className="size-4" />
              Your profile has both — you are ready to swap.
            </p>
          ) : (
            <p>
              Add at least one teaching skill and one learning goal to complete
              your skill profile.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
