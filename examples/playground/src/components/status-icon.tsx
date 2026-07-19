import type { IssueStatus } from '@/lib/issues'
import { cn } from '@/lib/utils'

/**
 * Linear-style status glyphs: a 14px circle whose fill state IS the status.
 * Backlog dashed, Todo empty, In Progress a partial pie, In Review nearly
 * full, Done a solid disc with a check. Colors are hand-picked per status —
 * this is chrome, not data, so they sit outside the theme tokens.
 */
const RING = {
  backlog: 'text-neutral-400 dark:text-neutral-500',
  todo: 'text-neutral-400 dark:text-neutral-400',
  in_progress: 'text-amber-500',
  in_review: 'text-indigo-500 dark:text-indigo-400',
  done: 'text-indigo-600 dark:text-indigo-400',
} satisfies Record<IssueStatus, string>

function pie(fraction: number): string {
  // Pie slice from 12 o'clock, radius 3 (inside the r=6 ring).
  const angle = 2 * Math.PI * fraction
  const x = 7 + 3 * Math.sin(angle)
  const y = 7 - 3 * Math.cos(angle)
  const large = fraction > 0.5 ? 1 : 0
  return `M7 7 L7 4 A3 3 0 ${large} 1 ${x} ${y} Z`
}

export function StatusIcon({ status, className }: { status: IssueStatus; className?: string }) {
  return (
    <svg
      viewBox="0 0 14 14"
      aria-hidden="true"
      className={cn('size-3.5 shrink-0', RING[status], className)}
    >
      {status === 'done' ? (
        <>
          <circle cx="7" cy="7" r="6" fill="currentColor" />
          <path
            d="M4.5 7.2 6.3 9l3.2-3.6"
            fill="none"
            stroke="white"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <circle
            cx="7"
            cy="7"
            r="6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeDasharray={status === 'backlog' ? '2 2' : undefined}
          />
          {status === 'in_progress' ? <path d={pie(0.4)} fill="currentColor" /> : null}
          {status === 'in_review' ? <path d={pie(0.75)} fill="currentColor" /> : null}
        </>
      )}
    </svg>
  )
}
