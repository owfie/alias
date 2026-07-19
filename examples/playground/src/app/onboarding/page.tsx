import { redirect } from 'next/navigation'
import { Check } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { PolynomialMark } from '@/components/logo'
import { finish, goBack, saveFirstProject, saveInvites, saveWorkspaceProfile } from './actions'

interface OnboardingRow {
  current_step: number
  completed_at: string | null
  studio_profile: { name?: string; kind?: string }
  first_production: string | null
  invited_emails: string[]
}

const TOTAL_STEPS = 4
const STEP_NAMES = ['Workspace profile', 'First project', 'Invite the team', 'Review & open']

const inputClass = 'h-8 text-[13px]'
const labelClass = 'flex flex-col gap-1.5 text-xs font-medium'

export default async function OnboardingPage() {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  const supabase = await createClient()
  const { data } = await supabase
    .from('org_onboarding')
    .select('current_step, completed_at, studio_profile, first_production, invited_emails')
    .eq('org_id', ctx.org.id)
    .maybeSingle<OnboardingRow>()

  // No wizard for this workspace, or already done — nothing to resume.
  if (!data || data.completed_at !== null) redirect('/board')
  const step = data.current_step

  return (
    <main className="grid min-h-dvh place-items-center bg-secondary px-4">
      <div className="w-full max-w-md rounded-xl border bg-card p-8 shadow-sm">
        <header className="flex items-start gap-3">
          <PolynomialMark className="size-8 shrink-0" />
          <div>
            <h1 className="text-base font-semibold">Set up {ctx.org.name}</h1>
            <p className="mt-0.5 text-xs text-muted-foreground" data-testid="wizard-step">
              Step {step} of {TOTAL_STEPS} · {STEP_NAMES[step - 1]}
            </p>
          </div>
        </header>

        <ol className="mt-5 flex items-center gap-1.5" aria-hidden="true">
          {STEP_NAMES.map((name, i) => {
            const state = i + 1 < step ? 'done' : i + 1 === step ? 'current' : 'todo'
            return (
              <li
                key={name}
                className={cn(
                  'grid size-5 place-items-center rounded-full border text-[10px] font-semibold',
                  state === 'done' && 'border-primary bg-primary text-primary-foreground',
                  state === 'current' && 'border-primary text-primary',
                  state === 'todo' && 'text-muted-foreground',
                )}
              >
                {state === 'done' ? <Check className="size-3" /> : i + 1}
              </li>
            )
          })}
          <span className="ml-2 text-xs text-muted-foreground">{STEP_NAMES[step - 1]}</span>
        </ol>

        <div className="mt-6">
          {step === 1 ? (
            <form action={saveWorkspaceProfile} className="flex flex-col gap-4">
              <label className={labelClass}>
                Workspace name
                <Input
                  name="name"
                  required
                  defaultValue={data.studio_profile.name ?? ''}
                  data-testid="wizard-studio-name"
                  className={inputClass}
                />
              </label>
              <label className={labelClass}>
                What kind of team?
                <select
                  name="kind"
                  defaultValue={data.studio_profile.kind ?? 'startup'}
                  className="h-8 rounded-md border bg-transparent px-2 text-[13px] shadow-xs"
                >
                  <option value="startup">Startup</option>
                  <option value="agency">Agency / consultancy</option>
                  <option value="enterprise">Enterprise team</option>
                  <option value="open-source">Open source</option>
                </select>
              </label>
              <div className="flex justify-end">
                <Button type="submit" size="sm" className="h-8" data-testid="wizard-continue">
                  Continue
                </Button>
              </div>
            </form>
          ) : step === 2 ? (
            <form action={saveFirstProject} className="flex flex-col gap-4">
              <p className="rounded-md bg-secondary px-3 py-2 text-xs text-muted-foreground">
                Profile saved: <strong data-testid="wizard-summary-name">{data.studio_profile.name}</strong>{' '}
                ({data.studio_profile.kind}). Progress lives server-side — leave and come back
                anytime.
              </p>
              <label className={labelClass}>
                Name your first project
                <Input
                  name="first_production"
                  required
                  placeholder="e.g. Mobile app"
                  defaultValue={data.first_production ?? ''}
                  data-testid="wizard-first-production"
                  className={inputClass}
                />
              </label>
              <div className="flex justify-between">
                <Button formAction={goBack} variant="ghost" size="sm" className="h-8" formNoValidate>
                  Back
                </Button>
                <Button type="submit" size="sm" className="h-8" data-testid="wizard-continue">
                  Continue
                </Button>
              </div>
            </form>
          ) : step === 3 ? (
            <form action={saveInvites} className="flex flex-col gap-4">
              <label className={labelClass}>
                Invite your team (comma or newline separated, optional)
                <textarea
                  name="invited_emails"
                  rows={3}
                  placeholder="ana@example.com, sam@example.com"
                  defaultValue={data.invited_emails.join(', ')}
                  className="rounded-md border bg-transparent px-2.5 py-2 text-[13px] shadow-xs"
                />
              </label>
              <div className="flex justify-between">
                <Button formAction={goBack} variant="ghost" size="sm" className="h-8" formNoValidate>
                  Back
                </Button>
                <Button type="submit" size="sm" className="h-8" data-testid="wizard-continue">
                  Continue
                </Button>
              </div>
            </form>
          ) : (
            <form action={finish} className="flex flex-col gap-4">
              <dl className="divide-y text-[13px]">
                <div className="flex justify-between py-2">
                  <dt className="text-muted-foreground">Workspace</dt>
                  <dd data-testid="wizard-summary-name">
                    {data.studio_profile.name} · {data.studio_profile.kind}
                  </dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-muted-foreground">First project</dt>
                  <dd>{data.first_production ?? '—'}</dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-muted-foreground">Invites</dt>
                  <dd className="max-w-56 truncate">
                    {data.invited_emails.length > 0 ? data.invited_emails.join(', ') : 'none yet'}
                  </dd>
                </div>
              </dl>
              <div className="flex justify-between">
                <Button formAction={goBack} variant="ghost" size="sm" className="h-8">
                  Back
                </Button>
                <Button type="submit" size="sm" className="h-8" data-testid="wizard-finish">
                  Open the workspace
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </main>
  )
}
