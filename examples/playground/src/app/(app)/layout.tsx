import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import {
  ChartNoAxesColumn,
  CreditCard,
  LayoutGrid,
  Box,
  Users,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import { NavLink } from '@/components/nav-link'
import { Badge } from '@/components/ui/badge'
import { SignOutButton } from './SignOutButton'

export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  // Owners/admins with an unfinished onboarding wizard land back in it —
  // progress is server-side state, which is why mid-wizard personas exist.
  // (/onboarding lives outside this layout group; no redirect loop.)
  if (ctx.can.manageMembers) {
    const supabase = await createClient()
    const { data: onboarding } = await supabase
      .from('org_onboarding')
      .select('completed_at')
      .eq('org_id', ctx.org.id)
      .maybeSingle()
    if (onboarding && onboarding.completed_at === null) redirect('/onboarding')
  }

  return (
    <div className="flex h-dvh bg-secondary text-[13px]">
      <aside className="flex w-[15rem] shrink-0 flex-col gap-4 px-3 py-3">
        <div className="flex items-center gap-2 px-1">
          <span
            aria-hidden="true"
            className="grid size-5 shrink-0 place-items-center rounded bg-primary text-[11px] font-bold text-primary-foreground"
          >
            {ctx.org.name.charAt(0)}
          </span>
          <span className="truncate font-semibold" data-testid="org-name">
            {ctx.org.name}
          </span>
          <Badge
            variant="outline"
            className="ml-auto h-[18px] shrink-0 rounded px-1.5 text-[10px] font-medium text-muted-foreground"
            data-testid="org-role"
          >
            {ctx.role}
          </Badge>
        </div>

        <nav className="flex flex-col gap-px" aria-label="Primary">
          <NavLink href="/board" testId="nav-board">
            <LayoutGrid className="size-4" strokeWidth={1.75} aria-hidden="true" />
            Board
          </NavLink>
          <NavLink href="/projects" testId="nav-projects">
            <Box className="size-4" strokeWidth={1.75} aria-hidden="true" />
            Projects
          </NavLink>
          {ctx.can.seeMembers ? (
            <NavLink href="/insights" testId="nav-insights">
              <ChartNoAxesColumn className="size-4" strokeWidth={1.75} aria-hidden="true" />
              Insights
            </NavLink>
          ) : null}
          {ctx.can.seeMembers ? (
            <NavLink href="/members" testId="nav-members">
              <Users className="size-4" strokeWidth={1.75} aria-hidden="true" />
              Members
            </NavLink>
          ) : null}
          {ctx.can.seeBilling ? (
            <NavLink href="/settings/billing" testId="nav-billing">
              <CreditCard className="size-4" strokeWidth={1.75} aria-hidden="true" />
              Billing
            </NavLink>
          ) : null}
        </nav>

        <div className="mt-auto flex items-center gap-2 px-1">
          <span className="truncate text-xs text-muted-foreground" data-testid="session-email">
            {ctx.userEmail}
          </span>
          <SignOutButton />
        </div>
      </aside>

      <main className="min-w-0 flex-1 py-2 pr-2">
        <div className="flex h-full flex-col overflow-hidden rounded-lg border bg-card shadow-xs">
          {children}
        </div>
      </main>
    </div>
  )
}
