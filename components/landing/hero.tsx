'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, BadgeCheck, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { KineticSwap } from '@/components/landing/kinetic-swap'
import { SKILLS } from '@/lib/data/skills'

/**
 * Landing hero: two big colour blocks (lavender and sand), a kinetic
 * "Teach X ⇄ Learn Y" headline and an oversized SkillSwap wordmark that
 * runs off the bottom edge.
 */
export function Hero() {
  const router = useRouter()

  const handleSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const query = new FormData(event.currentTarget).get('q')?.toString().trim()
    router.push(query ? `/explore?q=${encodeURIComponent(query)}` : '/explore')
  }

  return (
    <section className="relative isolate overflow-hidden border-b bg-background">
      {/* Colour blocks */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-lavender [clip-path:polygon(0_58%,62%_40%,100%_100%,0_100%)] md:[clip-path:polygon(0_46%,56%_30%,64%_100%,0_100%)]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 hidden bg-sand md:block md:[clip-path:polygon(70%_0,100%_0,100%_100%,58%_100%,64%_36%)]"
      />

      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-4 pt-12 md:px-6 md:pt-16">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex flex-col gap-6 rise-in">
            <p className="eyebrow">Peer-to-peer skill exchange · free for students</p>
            <h1 className="sr-only">SkillSwap: share what you know, learn what you love</h1>
            <KineticSwap />
          </div>

          <div className="flex max-w-sm flex-col gap-5 rise-in lg:pt-10" style={{ ['--delay' as string]: '150ms' }}>
            <p className="text-base leading-relaxed text-pretty text-foreground/80">
              Teach a skill you are good at, learn one you have always wanted. Prove your level with an assessment and get
              matched with students whose goals and timetable fit yours. No money changes hands.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg" className="h-11 border-2 border-ink bg-lime px-5 text-lime-foreground shadow-hard transition-transform hover:-translate-y-0.5 hover:bg-lime" render={<Link href="/register" />} nativeButton={false}>
                Start swapping
                <ArrowRight data-icon="inline-end" />
              </Button>
              <Button size="lg" variant="ghost" className="h-11" render={<Link href="/login" />} nativeButton={false}>
                Log in
              </Button>
            </div>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <BadgeCheck className="size-4 text-success" aria-hidden="true" />
              Verified teaching levels, 70% pass mark
            </p>
          </div>
        </div>

        <form role="search" onSubmit={handleSearch} className="flex w-full max-w-xl flex-col gap-2 rise-in sm:flex-row" style={{ ['--delay' as string]: '250ms' }}>
          <div className="relative flex-1">
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <label htmlFor="hero-search" className="sr-only">Search for a skill</label>
            <Input id="hero-search" name="q" type="search" placeholder="Try React, Rust or Data Analysis" className="h-11 border-ink/15 bg-card pl-9" />
          </div>
          <Button type="submit" size="lg" className="h-11">Explore skills</Button>
        </form>

        <div className="flex flex-wrap items-center gap-2 rise-in" style={{ ['--delay' as string]: '320ms' }}>
          <span className="eyebrow !text-lavender-foreground/80">Popular</span>
          {SKILLS.slice(0, 6).map((skill) => (
            <Link
              key={skill.id}
              href={`/explore?skill=${skill.id}`}
              className="rounded-full border border-lavender-foreground/25 bg-card/70 px-3 py-1 text-sm text-lavender-foreground backdrop-blur transition-colors hover:bg-card"
            >
              {skill.name}
            </Link>
          ))}
        </div>
      </div>

      {/* Oversized wordmark, cropped by the bottom edge. */}
      <p
        aria-hidden="true"
        className="pointer-events-none mt-6 translate-y-[12%] px-2 font-display text-[clamp(4.5rem,21vw,21rem)] leading-[0.78] font-bold tracking-[-0.06em] whitespace-nowrap select-none md:px-4"
      >
        <span className="text-primary">Skill</span>
        <span className="text-sand-foreground/35 md:text-sand-foreground/45">Swap</span>
      </p>
    </section>
  )
}
