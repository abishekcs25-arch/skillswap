import { cn } from '@/lib/utils'

/**
 * Renders a question prompt. Text between ``` fences is shown as a monospace
 * code block; everything else is plain text. React escapes both, so a prompt
 * can never inject markup.
 */
export function PromptText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/```[a-zA-Z+#-]*\n?/)
  return (
    <div className={cn('flex min-w-0 flex-col gap-3', className)}>
      {parts.map((part, i) => {
        if (!part.trim()) return null
        return i % 2 === 1 ? (
          <pre
            key={i}
            className="overflow-x-auto rounded-md border bg-muted/60 p-3 font-mono text-xs font-normal leading-relaxed text-foreground sm:text-sm"
          >
            <code>{part.replace(/\n$/, '')}</code>
          </pre>
        ) : (
          <span key={i} className="whitespace-pre-wrap break-words">
            {part.trim()}
          </span>
        )
      })}
    </div>
  )
}
