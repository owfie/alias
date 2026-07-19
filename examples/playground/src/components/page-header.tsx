import type { ReactNode } from 'react'

/** The content panel's slim top bar: title left, contextual meta right. */
export function PageHeader({ title, meta }: { title: ReactNode; meta?: ReactNode }) {
  return (
    <header className="flex h-11 shrink-0 items-center gap-3 border-b px-4">
      <h1 className="text-[13px] font-semibold">{title}</h1>
      {meta ? <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">{meta}</div> : null}
    </header>
  )
}
