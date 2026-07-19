import { redirect } from 'next/navigation'
import { Box, Globe } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'

const STATUS_META: Record<string, { label: string; dot: string }> = {
  planned: { label: 'Planned', dot: 'bg-neutral-400' },
  in_progress: { label: 'In Progress', dot: 'bg-amber-500' },
  paused: { label: 'Paused', dot: 'bg-orange-400' },
  completed: { label: 'Completed', dot: 'bg-indigo-500' },
}

export default async function ProjectsPage() {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  // RLS does the scoping: no .eq('org_id', …) filter on purpose — the rows
  // that come back are the rows Postgres says this identity may see.
  const supabase = await createClient()
  const { data: projects } = await supabase
    .from('projects')
    .select('id, name, status, client_visible')
    .order('created_at', { ascending: true })

  const isGuest = ctx.role === 'guest'

  return (
    <>
      <PageHeader
        title="Projects"
        meta={
          <span>
            {isGuest
              ? `Shared with you by ${ctx.org.name} — you see what the team marked shared. RLS, not a filter.`
              : `${ctx.org.name} · rows are scoped by row-level security, not by the query.`}
          </span>
        }
      />

      {projects && projects.length > 0 ? (
        <ul data-testid="projects-list">
          {projects.map((p) => {
            const meta = STATUS_META[p.status] ?? { label: p.status, dot: 'bg-neutral-400' }
            return (
              <li
                key={p.id}
                className="flex h-10 items-center gap-3 border-b px-4 text-[13px] transition-colors hover:bg-accent/50"
              >
                <Box className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-medium">{p.name}</span>
                {p.client_visible ? (
                  <Badge
                    variant="outline"
                    className="h-[18px] gap-1 rounded px-1.5 text-[10px] font-normal text-muted-foreground"
                    data-testid="client-chip"
                  >
                    <Globe className="size-2.5" aria-hidden="true" />
                    shared
                  </Badge>
                ) : null}
                <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className={`size-1.5 rounded-full ${meta.dot}`} aria-hidden="true" />
                  {meta.label}
                </span>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="grid flex-1 place-items-center" data-testid="projects-empty">
          <div className="text-center">
            <div
              aria-hidden="true"
              className="mx-auto mb-3 grid size-10 place-items-center rounded-lg border border-dashed"
            >
              <Box className="size-4 text-muted-foreground" strokeWidth={1.75} />
            </div>
            <h2 className="text-sm font-medium">No projects yet</h2>
            <p className="mt-1 max-w-56 text-xs text-muted-foreground">
              This workspace hasn&apos;t started anything. The first project starts here.
            </p>
          </div>
        </div>
      )}
    </>
  )
}
