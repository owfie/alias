import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import { finish, goBack, saveFirstProduction, saveInvites, saveStudioProfile } from './actions'
import styles from './onboarding.module.scss'

interface OnboardingRow {
  current_step: number
  completed_at: string | null
  studio_profile: { name?: string; kind?: string }
  first_production: string | null
  invited_emails: string[]
}

const TOTAL_STEPS = 4
const STEP_NAMES = ['Studio profile', 'First production', 'Invite the crew', 'Review & open']

export default async function OnboardingPage() {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  const supabase = await createClient()
  const { data } = await supabase
    .from('org_onboarding')
    .select('current_step, completed_at, studio_profile, first_production, invited_emails')
    .eq('org_id', ctx.org.id)
    .maybeSingle<OnboardingRow>()

  // No wizard for this org, or already done — nothing to resume.
  if (!data || data.completed_at !== null) redirect('/projects')
  const step = data.current_step

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <header className={styles.head}>
          <span className={styles.mark} aria-hidden="true" />
          <div>
            <h1>Set up {ctx.org.name}</h1>
            <p className={styles.progress} data-testid="wizard-step">
              Step {step} of {TOTAL_STEPS} · {STEP_NAMES[step - 1]}
            </p>
          </div>
        </header>

        <ol className={styles.rail} aria-hidden="true">
          {STEP_NAMES.map((name, i) => (
            <li key={name} data-state={i + 1 < step ? 'done' : i + 1 === step ? 'current' : 'todo'}>
              {name}
            </li>
          ))}
        </ol>

        {step === 1 ? (
          <form action={saveStudioProfile} className={styles.form}>
            <label>
              Studio name
              <input
                name="name"
                required
                defaultValue={data.studio_profile.name ?? ''}
                data-testid="wizard-studio-name"
              />
            </label>
            <label>
              What kind of shop?
              <select name="kind" defaultValue={data.studio_profile.kind ?? 'indie'}>
                <option value="indie">Independent production</option>
                <option value="post">Post house</option>
                <option value="agency">Agency / branded content</option>
                <option value="studio">Studio</option>
              </select>
            </label>
            <div className={styles.actions}>
              <button type="submit" className={styles.primary} data-testid="wizard-continue">
                Continue
              </button>
            </div>
          </form>
        ) : step === 2 ? (
          <form action={saveFirstProduction} className={styles.form}>
            <p className={styles.hint}>
              Profile saved: <strong data-testid="wizard-summary-name">{data.studio_profile.name}</strong>{' '}
              ({data.studio_profile.kind}). Progress lives server-side — leave and come back
              anytime.
            </p>
            <label>
              Name your first production
              <input
                name="first_production"
                required
                placeholder="e.g. The Long Take"
                defaultValue={data.first_production ?? ''}
                data-testid="wizard-first-production"
              />
            </label>
            <div className={styles.actions}>
              <button formAction={goBack} className={styles.ghost} formNoValidate>
                Back
              </button>
              <button type="submit" className={styles.primary} data-testid="wizard-continue">
                Continue
              </button>
            </div>
          </form>
        ) : step === 3 ? (
          <form action={saveInvites} className={styles.form}>
            <label>
              Invite your crew (comma or newline separated, optional)
              <textarea
                name="invited_emails"
                rows={3}
                placeholder="gaffer@example.com, editor@example.com"
                defaultValue={data.invited_emails.join(', ')}
              />
            </label>
            <div className={styles.actions}>
              <button formAction={goBack} className={styles.ghost} formNoValidate>
                Back
              </button>
              <button type="submit" className={styles.primary} data-testid="wizard-continue">
                Continue
              </button>
            </div>
          </form>
        ) : (
          <form action={finish} className={styles.form}>
            <dl className={styles.review}>
              <div>
                <dt>Studio</dt>
                <dd data-testid="wizard-summary-name">
                  {data.studio_profile.name} · {data.studio_profile.kind}
                </dd>
              </div>
              <div>
                <dt>First production</dt>
                <dd>{data.first_production ?? '—'}</dd>
              </div>
              <div>
                <dt>Invites</dt>
                <dd>{data.invited_emails.length > 0 ? data.invited_emails.join(', ') : 'none yet'}</dd>
              </div>
            </dl>
            <div className={styles.actions}>
              <button formAction={goBack} className={styles.ghost}>
                Back
              </button>
              <button type="submit" className={styles.primary} data-testid="wizard-finish">
                Open the studio
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  )
}
