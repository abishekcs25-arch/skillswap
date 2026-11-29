'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

const PAIRS: [string, string][] = [
  ['Java', 'React'],
  ['Python', 'DBMS'],
  ['C++', 'Machine Learning'],
  ['Data Structures', 'Rust'],
  ['HTML/CSS', 'Cloud'],
  ['DevOps', 'Deep Learning'],
]

const HOLD_MS = 2600

/** One word whose letters rise and stretch into place, re-animating whenever the word changes. */
function KineticWord({ word, className }: { word: string; className?: string }) {
  return (
    <span key={word} className={cn('inline-block whitespace-nowrap', className)} aria-hidden="true">
      {Array.from(word).map((char, index) => (
        <span key={`${word}-${index}`} className="kinetic-letter" style={{ ['--i' as string]: index }}>
          {char === ' ' ? ' ' : char}
        </span>
      ))}
    </span>
  )
}

/** "Teach Java ⇄ Learn React", cycling through skill pairs. */
export function KineticSwap() {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce || paused) return
    const timer = setInterval(() => setIndex((current) => (current + 1) % PAIRS.length), HOLD_MS)
    return () => clearInterval(timer)
  }, [paused])

  const [teach, learn] = PAIRS[index]

  return (
    <p
      className="font-display text-[clamp(2.4rem,7.2vw,6.2rem)] leading-[0.95] font-semibold tracking-[-0.035em] text-ink"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <span className="sr-only">Teach what you know, learn what you love. For example, teach {teach} and learn {learn}.</span>
      <span className="block" aria-hidden="true">
        <span className="text-ink/45">Teach </span>
        <KineticWord word={teach} className="text-primary" />
      </span>
      <span className="block" aria-hidden="true">
        <span className="text-ink/45">Learn </span>
        <KineticWord word={learn} className="text-ink" />
        <span className="ml-[0.15em] inline-block translate-y-[-0.08em] text-[0.6em] text-primary">⇄</span>
      </span>
    </p>
  )
}
