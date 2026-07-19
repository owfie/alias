import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { inviteMember } from './actions'

interface Teammate {
  id: string
  email: string
  display_name: string
  role: string
  invited_at: string
}

function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?'
}

export default async function MembersPage() {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  if (!ctx.can.seeMembers) {
    return (
      <>
        <PageHeader title="Members" />
        <div className="grid flex-1 place-items-center" data-testid="team-not-available">
          <p className="max-w-64 text-center text-xs text-muted-foreground">
            The member list isn&apos;t part of your view of this workspace.
          </p>
        </div>
      </>
    )
  }

  const supabase = await createClient()
  const [{ data: teammates }, { data: billing }] = await Promise.all([
    supabase.from('teammates').select('*').order('invited_at').returns<Teammate[]>(),
    supabase.from('billing_state').select('seats, plan').eq('org_id', ctx.org.id).maybeSingle(),
  ])

  const used = teammates?.length ?? 0
  const seats = billing?.seats ?? 1
  const full = used >= seats

  return (
    <>
      <PageHeader
        title="Members"
        meta={
          <span data-testid="seat-meter">
            {used} of {seats} seats in use
          </span>
        }
      />

      <div className="flex-1 overflow-y-auto">
        <div className="mx-4 mt-3 h-1 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
          <div
            className={`h-full rounded-full ${full ? 'bg-orange-500' : 'bg-primary'}`}
            style={{ width: `${Math.min(100, (used / Math.max(1, seats)) * 100)}%` }}
            data-full={full}
          />
        </div>

        {teammates && teammates.length > 0 ? (
          <ul className="mt-2" data-testid="team-list">
            {teammates.map((t) => (
              <li key={t.id} className="flex h-11 items-center gap-3 border-b px-4 text-[13px]">
                <span
                  aria-hidden="true"
                  className="grid size-5.5 place-items-center rounded-full bg-accent text-[10px] font-semibold text-accent-foreground"
                >
                  {initials(t.display_name)}
                </span>
                <span className="font-medium">{t.display_name}</span>
                <span className="text-xs text-muted-foreground">{t.email}</span>
                <Badge
                  variant="outline"
                  className="ml-auto h-[18px] rounded px-1.5 text-[10px] font-medium text-muted-foreground"
                  data-role={t.role}
                >
                  {t.role}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <div className="grid place-items-center py-16" data-testid="team-empty">
            <p className="text-xs text-muted-foreground">Nobody here yet.</p>
          </div>
        )}

        {ctx.can.manageMembers ? (
          full ? (
            <div
              className="mx-4 my-4 flex items-center gap-2 rounded-md border border-orange-500/30 bg-orange-500/5 px-3 py-2.5 text-[13px]"
              data-testid="invite-blocked"
            >
              <strong className="font-medium">All seats are in use.</strong>
              <span className="text-muted-foreground">
                Free a seat or{' '}
                <Link href="/settings/billing" className="text-foreground underline underline-offset-2">
                  upgrade the plan
                </Link>{' '}
                to invite more people.
              </span>
            </div>
          ) : (
            <form action={inviteMember} className="mx-4 my-4 flex max-w-2xl items-center gap-2">
              <Input name="email" type="email" required placeholder="email@example.com" className="h-8 text-[13px]" />
              <Input name="display_name" placeholder="Name (optional)" className="h-8 text-[13px]" />
              <select
                name="role"
                defaultValue="member"
                className="h-8 rounded-md border bg-transparent px-2 text-[13px] shadow-xs"
              >
                <option value="admin">admin</option>
                <option value="lead">lead</option>
                <option value="member">member</option>
                <option value="guest">guest</option>
              </select>
              <Button type="submit" size="sm" className="h-8" data-testid="invite-cta">
                Invite
              </Button>
            </form>
          )
        ) : (
          <p className="mx-4 my-4 text-xs text-muted-foreground">
            Read-only: only owners and admins manage members.
          </p>
        )}
      </div>
    </>
  )
}
