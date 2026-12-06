import { cn } from '@/lib/utils'

interface SectionHeadingProps {
  eyebrow: string
  title: string
  description?: string
  align?: 'left' | 'center'
  id?: string
}

/** Calm editorial heading: small mono eyebrow, large display title. */
export function SectionHeading({ eyebrow, title, description, align = 'left', id }: SectionHeadingProps) {
  return (
    <div className={cn('flex max-w-3xl flex-col gap-4', align === 'center' && 'mx-auto items-center text-center')}>
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={id} className="font-display text-4xl leading-[1.02] font-semibold tracking-tight text-balance text-foreground md:text-6xl">
        {title}
      </h2>
      {description && <p className="max-w-xl text-lg text-pretty text-muted-foreground">{description}</p>}
    </div>
  )
}
