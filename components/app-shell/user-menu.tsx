
'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronsUpDown, LogOut, Settings, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { resetStore } from '@/lib/data/store'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { SidebarMenuButton } from '@/components/ui/sidebar'
import { UserAvatar } from '@/components/shared/user-avatar'

type CurrentUser = {
  name: string
  email: string
  college: string
}

function useCurrentUser() {
  const [user, setUser] = useState<CurrentUser>({
    name: 'Loading...',
    email: '',
    college: '',
  })

  const router = useRouter()

  useEffect(() => {
    async function loadUser() {
      const supabase = createClient()

      const { data: { user }, error } = await supabase.auth.getUser()

      if (error || !user) {
        router.replace('/login')
        return
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, college')
        .eq('id', user.id)
        .single()

      setUser({
        name: profile?.full_name || user.user_metadata?.full_name || 'User',
        email: user.email || '',
        college: profile?.college || '',
      })
    }

    loadUser()
  }, [router])

  return user
}

function UserMenuItems({ user }: { user: CurrentUser }) {
  const router = useRouter()

  const handleSignOut = async () => {
    const supabase = createClient()

    const { error } = await supabase.auth.signOut()

    if (error) {
      toast.error('Sign out failed', {
        description: error.message,
      })
      return
    }

    resetStore()

    toast.success('Signed out', {
      description: 'See you soon, keep swapping skills!',
    })

    router.replace('/login')
    router.refresh()
  }

  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuLabel className="flex items-center gap-2 py-2">
          <UserAvatar name={user.name} className="size-8" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium text-foreground">
              {user.name}
            </span>
            <span className="truncate text-xs font-normal text-muted-foreground">
              {user.email}
            </span>
          </span>
        </DropdownMenuLabel>
      </DropdownMenuGroup>

      <DropdownMenuSeparator />

      <DropdownMenuGroup>
        <DropdownMenuItem onClick={() => router.push('/profile')}>
          <UserRound />
          My Profile
        </DropdownMenuItem>

        <DropdownMenuItem onClick={() => router.push('/settings')}>
          <Settings />
          Settings
        </DropdownMenuItem>
      </DropdownMenuGroup>

      <DropdownMenuSeparator />

      <DropdownMenuGroup>
        <DropdownMenuItem variant="destructive" onClick={handleSignOut}>
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </>
  )
}

export function SidebarUserMenu() {
  const user = useCurrentUser()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <SidebarMenuButton size="lg" tooltip={user.name} />
        }
      >
        <UserAvatar name={user.name} className="size-8" />

        <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
          <span className="truncate text-sm font-medium">
            {user.name}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {user.college}
          </span>
        </span>

        <ChevronsUpDown className="ml-auto" />
      </DropdownMenuTrigger>

      <DropdownMenuContent side="top" align="start" className="w-60">
        <UserMenuItems user={user} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function HeaderUserMenu() {
  const user = useCurrentUser()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full"
            aria-label="Open profile menu"
          />
        }
      >
        <UserAvatar name={user.name} className="size-8" />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-60">
        <UserMenuItems user={user} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
