import { ArrowLeftRight, ClipboardCheck, Sparkles, UserRoundPlus } from 'lucide-react'

import { SectionHeading } from '@/components/landing/section-heading'

const STEPS = [
  {
    icon: UserRoundPlus,
    title: 'Create your skill profile',
    description: 'List what you can teach, what you want to learn, your current level and when you are free.',
  },
  {
    icon: ClipboardCheck,
    title: 'Verify your level',
    description: 'Optionally take a skill assessment. Passing unlocks a verified badge for that teaching level.',
  },
  {
    icon: Sparkles,
    title: 'Get matched',
    description: 'Our matching engine ranks partners by skill fit, desired level, verification and availability.',
  },
  {
    icon: ArrowLeftRight,
    title: 'Swap and grow',
    description: 'Send a request, schedule sessions, chat and share resources. No money changes hands.',
  },
]

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-it-works-title" className="scroll-mt-16 py-24 md:py-32">
      <div className="mx-auto flex max-w-7xl flex-col gap-14 px-4 md:px-6">
        <SectionHeading
          id="how-it-works-title"
          eyebrow="How SkillSwap works"
          title="From sign-up to your first session in four steps"
          description="A simple, structured flow so both partners know exactly what they are teaching and learning."
        />
        {/* A guided walk-through: one row per step, a giant step number on the left. */}
        <ol className="flex flex-col border-t">
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              className="group grid grid-cols-[auto_1fr] items-baseline gap-x-6 gap-y-2 border-b py-8 md:grid-cols-[10rem_1fr_1.2fr] md:py-10"
            >
              <span className="font-display text-5xl font-semibold tracking-tight text-lavender transition-colors group-hover:text-primary md:text-7xl">
                0{index + 1}
              </span>
              <h3 className="flex items-center gap-3 font-display text-2xl font-semibold md:text-3xl">
                <step.icon aria-hidden="true" className="size-6 shrink-0 text-primary" />
                {step.title}
              </h3>
              <p className="col-span-2 text-pretty text-muted-foreground md:col-span-1 md:text-lg">{step.description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
