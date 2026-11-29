'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bell, Eye, KeyRound, LogOut, Mail, Trash2, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { PageHeader } from '@/components/shared/page-header'
import { refresh, resetStore } from '@/lib/data/store'
import { createClient } from '@/lib/supabase/client'

interface NotificationPrefs {
  requests: boolean
  sessions: boolean
  messages: boolean
  assessments: boolean
}

const DEFAULT_PREFS: NotificationPrefs = { requests: true, sessions: true, messages: true, assessments: true }

const PREF_LABELS: { key: keyof NotificationPrefs; title: string; description: string }[] = [
  { key: 'requests', title: 'Exchange requests', description: 'When someone asks to swap with you, or answers your request' },
  { key: 'sessions', title: 'Sessions', description: 'Booked, rescheduled or cancelled sessions' },
  { key: 'messages', title: 'Messages', description: 'New messages from your partners' },
  { key: 'assessments', title: 'Assessments', description: 'Results and new verification badges' },
]

const MIN_PASSWORD = 8

export function SettingsPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState('')
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS)
  const [discoverable, setDiscoverable] = useState(true)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleteOpen, setDeleteOpen] = useState(false)

  useEffect(() => {
    const load = async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.replace('/login?next=/settings')
        return
      }
      setUserId(user.id)
      setEmail(user.email ?? '')
      setNewEmail(user.email ?? '')
      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, is_discoverable, notification_prefs')
        .eq('id', user.id)
        .maybeSingle()
      if (error) toast.error('Could not load your settings', { description: error.message })
      setFullName(data?.full_name ?? '')
      setDiscoverable(data?.is_discoverable !== false)
      setPrefs({ ...DEFAULT_PREFS, ...(data?.notification_prefs ?? {}) })
      setLoading(false)
    }
    void load()
  }, [router])

  const setError = (key: string, message: string | null) =>
    setErrors((current) => {
      const next = { ...current }
      if (message) next[key] = message
      else delete next[key]
      return next
    })

  const saveProfile = async (patch: Record<string, unknown>, label: string, key: string) => {
    setSaving(key)
    const { error } = await createClient().from('profiles').update(patch).eq('id', userId)
    setSaving(null)
    if (error) {
      toast.error(`${label} not saved`, { description: error.message })
      return false
    }
    toast.success(`${label} saved`)
    void refresh()
    return true
  }

  const saveName = async () => {
    const name = fullName.trim()
    if (name.length < 2) return setError('name', 'Enter your full name.')
    setError('name', null)
    await saveProfile({ full_name: name }, 'Name', 'name')
  }

  const saveEmail = async () => {
    const value = newEmail.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return setError('email', 'Enter a valid email address.')
    if (value === email) return setError('email', 'That is already your email.')
    setError('email', null)
    setSaving('email')
    const { error } = await createClient().auth.updateUser({ email: value })
    setSaving(null)
    if (error) return setError('email', error.message)
    toast.success('Check your inbox', { description: `Confirm the change from the link sent to ${value}.` })
  }

  const savePassword = async () => {
    if (password.length < MIN_PASSWORD) return setError('password', `Use at least ${MIN_PASSWORD} characters.`)
    if (password !== confirm) return setError('password', 'The two passwords do not match.')
    setError('password', null)
    setSaving('password')
    const { error } = await createClient().auth.updateUser({ password })
    setSaving(null)
    if (error) return setError('password', error.message)
    setPassword('')
    setConfirm('')
    toast.success('Password changed')
  }

  const togglePref = async (key: keyof NotificationPrefs, value: boolean) => {
    const next = { ...prefs, [key]: value }
    setPrefs(next)
    const saved = await saveProfile({ notification_prefs: next }, 'Notification preference', `pref-${key}`)
    if (!saved) setPrefs(prefs)
  }

  const toggleDiscoverable = async (value: boolean) => {
    setDiscoverable(value)
    const saved = await saveProfile({ is_discoverable: value }, 'Privacy setting', 'privacy')
    if (!saved) setDiscoverable(!value)
  }

  const signOutEverywhere = async () => {
    setSaving('signout')
    const { error } = await createClient().auth.signOut({ scope: 'global' })
    setSaving(null)
    if (error) return toast.error('Sign out failed', { description: error.message })
    resetStore()
    toast.success('Signed out on every device')
    router.replace('/login')
    router.refresh()
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Settings" description="Account, notification and privacy preferences." />
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-48 rounded-xl" />)}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description="Account, notification and privacy preferences." />

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><UserRound className="size-5 text-primary" aria-hidden="true" />Account</CardTitle><CardDescription>Your name is shown to partners. Edit the rest of your profile on the Profile page.</CardDescription></CardHeader>
        <CardContent className="flex flex-col gap-6">
          <Field id="settings-name" label="Full name" error={errors.name}>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input id="settings-name" value={fullName} onChange={(event) => { setFullName(event.target.value); setError('name', null) }} autoComplete="name" />
              <Button onClick={() => void saveName()} disabled={saving === 'name'}>Save name</Button>
            </div>
          </Field>
          <Field id="settings-email" label="Email" error={errors.email} hint="We send a confirmation link to the new address before switching.">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input id="settings-email" type="email" value={newEmail} onChange={(event) => { setNewEmail(event.target.value); setError('email', null) }} className="pl-9" autoComplete="email" />
              </div>
              <Button variant="outline" onClick={() => void saveEmail()} disabled={saving === 'email'}>Change email</Button>
            </div>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><KeyRound className="size-5 text-primary" aria-hidden="true" />Password and sign-in</CardTitle><CardDescription>Choose a password at least {MIN_PASSWORD} characters long.</CardDescription></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2"><Label htmlFor="new-password">New password</Label><Input id="new-password" type="password" value={password} onChange={(event) => { setPassword(event.target.value); setError('password', null) }} autoComplete="new-password" /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="confirm-password">Confirm new password</Label><Input id="confirm-password" type="password" value={confirm} onChange={(event) => { setConfirm(event.target.value); setError('password', null) }} autoComplete="new-password" /></div>
          </div>
          {errors.password && <p className="text-sm text-destructive" role="alert">{errors.password}</p>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void savePassword()} disabled={saving === 'password'}>Update password</Button>
            <Button variant="outline" onClick={() => void signOutEverywhere()} disabled={saving === 'signout'}><LogOut data-icon="inline-start" />Sign out on all devices</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Bell className="size-5 text-primary" aria-hidden="true" />Notifications</CardTitle><CardDescription>Choose what shows up in your notification bell.</CardDescription></CardHeader>
        <CardContent className="flex flex-col gap-3">
          {PREF_LABELS.map((item) => (
            <ToggleRow key={item.key} id={`pref-${item.key}`} title={item.title} description={item.description} checked={prefs[item.key]} disabled={saving === `pref-${item.key}`} onChange={(value) => void togglePref(item.key, value)} />
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Eye className="size-5 text-primary" aria-hidden="true" />Privacy</CardTitle><CardDescription>Control who can find you.</CardDescription></CardHeader>
        <CardContent>
          <ToggleRow id="privacy-discoverable" title="Show me in Explore and matching" description="When off, other students cannot find you or send new requests. Existing exchanges keep working." checked={discoverable} disabled={saving === 'privacy'} onChange={(value) => void toggleDiscoverable(value)} />
        </CardContent>
      </Card>

      <Card className="border-destructive/30">
        <CardHeader><CardTitle className="flex items-center gap-2 text-destructive"><Trash2 className="size-5" aria-hidden="true" />Delete account</CardTitle><CardDescription>Permanently remove your account, skills, exchanges, sessions, messages and reviews.</CardDescription></CardHeader>
        <CardContent><Button variant="destructive" onClick={() => setDeleteOpen(true)}>Delete my account</Button></CardContent>
      </Card>

      {deleteOpen && <DeleteAccountDialog email={email} onClose={() => setDeleteOpen(false)} />}
    </div>
  )
}

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

function ToggleRow({ id, title, description, checked, disabled, onChange }: { id: string; title: string; description: string; checked: boolean; disabled?: boolean; onChange: (value: boolean) => void }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 hover:bg-muted/40">
      <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={(value) => onChange(value === true)} className="mt-0.5" />
      <span className="flex flex-col gap-0.5"><span className="text-sm font-medium">{title}</span><span className="text-xs text-muted-foreground">{description}</span></span>
    </label>
  )
}

function DeleteAccountDialog({ email, onClose }: { email: string; onClose: () => void }) {
  const router = useRouter()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirmDelete = async () => {
    if (typed.trim().toLowerCase() !== 'delete') {
      setError('Type DELETE to confirm.')
      return
    }
    setBusy(true)
    const response = await fetch('/api/account', { method: 'DELETE' })
    const body = (await response.json().catch(() => ({}))) as { error?: string }
    if (!response.ok) {
      setBusy(false)
      setError(body.error ?? 'Could not delete your account.')
      return
    }
    await createClient().auth.signOut()
    resetStore()
    toast.success('Your account was deleted')
    router.replace('/')
    router.refresh()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Delete {email || 'your account'}?</DialogTitle>
          <DialogDescription>This cannot be undone. Your partners will lose your shared exchanges and messages.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Label htmlFor="delete-confirm">Type DELETE to confirm</Label>
          <Input id="delete-confirm" value={typed} onChange={(event) => { setTyped(event.target.value); setError(null) }} autoComplete="off" />
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Keep my account</Button>
          <Button variant="destructive" onClick={() => void confirmDelete()} disabled={busy}><Trash2 data-icon="inline-start" />Delete permanently</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
