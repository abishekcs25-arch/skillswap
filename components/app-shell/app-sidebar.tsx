'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import { LogoMark } from '@/components/shared/logo'
import { SidebarUserMenu } from '@/components/app-shell/user-menu'
import { APP_NAV } from '@/lib/navigation'
import { currentUser, useAppState } from '@/lib/data/store'
import { buildConversations } from '@/lib/data/messages'

export function AppSidebar() {
  const pathname = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()
  const { state, ready } = useAppState()
  const isAdmin = ready && currentUser().role === 'admin'

  // Live counts: requests waiting for your reply, and unread messages.
  const badges = useMemo((): Record<string, number> => {
    if (!ready) return {} as Record<string, number>
    const waiting = state.exchanges.filter((e) => e.status === 'pending' && e.respondentId === state.meId).length
    const unread = buildConversations(state.messages, state.exchanges, state.meId, state.lastRead)
      .reduce((sum, conversation) => sum + conversation.unread, 0)
    return { '/exchanges': waiting, '/messages': unread }
  }, [ready, state])

  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false)
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href="/dashboard" onClick={closeOnMobile} />} tooltip="SkillSwap">
              <LogoMark />
              <span className="flex flex-col leading-tight">
                <span className="font-semibold tracking-tight">
                  Skill<span className="text-primary">Swap</span>
                </span>
                <span className="text-xs text-muted-foreground">Peer-to-peer learning</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {APP_NAV.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`)
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        isActive={isActive}
                        tooltip={item.title}
                        render={<Link href={item.href} onClick={closeOnMobile} aria-current={isActive ? 'page' : undefined} />}
                      >
                        <item.icon />
                        <span>{item.title}</span>
                      </SidebarMenuButton>
                      {(badges[item.href] ?? 0) > 0 && <SidebarMenuBadge>{badges[item.href]}</SidebarMenuBadge>}
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          {isAdmin && (
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Admin console" render={<Link href="/admin" onClick={closeOnMobile} />}>
              <ShieldCheck />
              <span>Admin console</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          )}
          <SidebarMenuItem>
            <SidebarUserMenu />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
