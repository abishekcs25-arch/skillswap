import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Logo } from '@/components/shared/logo'
import { SKILLS } from '@/lib/data/skills'

const FOOTER_LINKS = [
  {
    title: 'Platform',
    links: [
      { label: 'Explore skills', href: '/explore' },
      { label: 'Assessments', href: '/assessments' },
      { label: 'Verification', href: '/verification' },
      { label: 'Skill matching', href: '/matches' },
    ],
  },
  {
    title: 'Skills',
    links: SKILLS.map((skill) => ({ label: skill.name, href: `/explore?skill=${skill.id}` })),
  },
  {
    title: 'Account',
    links: [
      { label: 'Log in', href: '/login' },
      { label: 'Create account', href: '/register' },
      { label: 'Dashboard', href: '/dashboard' },
      
    ],
  },
]

export function CallToAction() {
  return (
    <section aria-labelledby="cta-title" className="px-4 pb-20 md:px-6 md:pb-24">
      <div className="relative mx-auto flex max-w-7xl flex-col items-start gap-8 overflow-hidden rounded-3xl bg-lavender px-6 py-14 text-lavender-foreground md:flex-row md:items-end md:justify-between md:px-12 md:py-20">
        <div aria-hidden="true" className="absolute -right-20 -bottom-24 size-80 rotate-[18deg] rounded-[4rem] bg-sand/70" />
        <div className="relative flex max-w-2xl flex-col gap-3">
          <h2 id="cta-title" className="font-display text-4xl leading-[1] font-semibold tracking-tight text-balance md:text-6xl">
            Ready to make your first swap?
          </h2>
          <p className="text-lg text-pretty text-lavender-foreground/80">
            Set up your skill profile in a few minutes and get match suggestions straight away.
          </p>
        </div>
        <div className="relative flex flex-wrap gap-2">
          <Button size="lg" className="h-11 border-2 border-ink bg-lime px-5 text-lime-foreground shadow-hard hover:bg-lime/90" render={<Link href="/register" />} nativeButton={false}>
            Create free account
            <ArrowRight data-icon="inline-end" />
          </Button>
          <Button
            size="lg"
            variant="ghost"
            className="h-11 text-lavender-foreground hover:bg-lavender-foreground/10 hover:text-lavender-foreground"
            render={<Link href="/explore" />}
            nativeButton={false}
          >
            Browse teachers
          </Button>
        </div>
      </div>
    </section>
  )
}

export function SiteFooter() {
  return (
    <footer className="border-t bg-card">
      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-4 py-12 md:px-6">
        <div className="grid gap-10 md:grid-cols-[1.5fr_repeat(3,1fr)]">
          <div className="flex max-w-xs flex-col gap-3">
            <Logo />
            <p className="text-sm text-pretty text-muted-foreground">
              An AI-assisted, peer-to-peer platform for exchanging skills without monetary transactions.
            </p>
          </div>
          {FOOTER_LINKS.map((column) => (
            <nav key={column.title} aria-label={column.title} className="flex flex-col gap-3">
              <h3 className="text-sm font-medium text-foreground">{column.title}</h3>
              <ul className="flex flex-col gap-2">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <Separator />
        <div className="flex flex-col gap-2 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>{`© ${new Date().getFullYear()} SkillSwap. Built for learners, by learners.`}</p>
          <p>Made by students, for students.</p>
        </div>
      </div>
    </footer>
  )
}
