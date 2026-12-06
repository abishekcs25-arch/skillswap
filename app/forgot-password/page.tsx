
'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Logo } from '@/components/shared/logo'

export default function Page() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const supabase = createClient()
  const router = useRouter()

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    if (!email.trim()) {
      toast.error('Please enter your email address.')
      return
    }

    setLoading(true)

    const { error } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      }
    )

    setLoading(false)

    if (error) {
      toast.error('Unable to send reset email', {
        description: error.message,
      })
      return
    }

    setSubmitted(true)
  }

  return (
    <main className="flex min-h-svh flex-col items-center justify-center bg-background p-6">
      <div className="flex w-full max-w-md flex-col items-center gap-6">
        <Logo />

        <div className="flex w-full flex-col gap-2 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">
            Forgot password?
          </h1>

          {submitted ? (
            <p className="text-sm text-muted-foreground">
              If an account exists with that email, you will receive a
              password reset link. Please check your inbox.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Enter your registered email address and we'll send you a
              link to reset your password.
            </p>
          )}
        </div>

        {!submitted ? (
          <form onSubmit={handleSubmit} className="flex w-full flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label htmlFor="email" className="text-sm font-medium">
                Email address
              </label>

              <input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Sending...' : 'Send reset link'}
            </Button>
          </form>
        ) : (
          <Button
            className="w-full"
            variant="outline"
            onClick={() => {
              setSubmitted(false)
              setEmail('')
            }}
          >
            Try another email
          </Button>
        )}

        <Button
          variant="ghost"
          onClick={() => router.push('/login')}
          className="w-full"
        >
          Back to login
        </Button>
      </div>
    </main>
  )
}
