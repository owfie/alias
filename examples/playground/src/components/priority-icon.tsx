import type { IssuePriority } from '@/lib/issues'
import { PRIORITY_LABELS } from '@/lib/issues'
import { cn } from '@/lib/utils'

/**
 * Linear-style priority glyphs: signal bars for low/medium/high, a filled
 * alert square for urgent, a faint dash for none.
 */
export function PriorityIcon({ priority, className }: { priority: IssuePriority; className?: string }) {
  const title = PRIORITY_LABELS[priority]
  if (priority === 'urgent') {
    return (
      <svg viewBox="0 0 14 14" aria-label={title} className={cn('size-3.5 shrink-0 text-orange-500', className)}>
        <rect x="0.5" y="0.5" width="13" height="13" rx="3" fill="currentColor" />
        <path d="M7 3.4v4.4" stroke="white" strokeWidth="1.7" strokeLinecap="round" />
        <circle cx="7" cy="10.4" r="0.9" fill="white" />
      </svg>
    )
  }
  if (priority === 'none') {
    return (
      <svg viewBox="0 0 14 14" aria-label={title} className={cn('size-3.5 shrink-0 text-neutral-300 dark:text-neutral-600', className)}>
        <path d="M3 7h8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    )
  }
  const lit = priority === 'low' ? 1 : priority === 'medium' ? 2 : 3
  return (
    <svg viewBox="0 0 14 14" aria-label={title} className={cn('size-3.5 shrink-0 text-neutral-500 dark:text-neutral-400', className)}>
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={1.5 + i * 4}
          y={9 - i * 3}
          width="2.6"
          height={3.5 + i * 3}
          rx="1.1"
          fill="currentColor"
          opacity={i < lit ? 1 : 0.25}
        />
      ))}
    </svg>
  )
}
