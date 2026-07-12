import { defineAliasConfig, definePersona } from '@alias-is/next'
import { supabaseAdapter } from '@alias-is/adapter-supabase'
import { ensureOrgMembership, seeds } from '@/lib/seeds'

export default defineAliasConfig({
  adapter: supabaseAdapter({
    // url/keys read from env (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
    // SUPABASE_SERVICE_ROLE_KEY — the latter never leaves the server).
    ensureMembership: ensureOrgMembership,
  }),

  personas: [
    // ── Billing states ───────────────────────────────────────────────────────
    definePersona({
      id: 'trial-day-13',
      label: 'Trial user · day 13 · no card',
      group: 'Billing states',
      // owner, not member: solo trial founder (and 'member' left the role set)
      identity: { email: 'trial-day-13@personas.local', org: 'trial-co', orgRole: 'owner' },
      scenario: 'trial-13-no-card',
    }),
    definePersona({
      id: 'expired-card',
      label: 'Pro · expired card',
      group: 'Billing states',
      identity: { email: 'expired-card@personas.local', org: 'sunset', orgRole: 'admin' },
      scenario: 'expired-card',
    }),
    definePersona({
      id: 'seats-full',
      label: 'Pro · all seats filled',
      group: 'Billing states',
      identity: { email: 'seats-full@personas.local', org: 'halcyon', orgRole: 'admin' },
      scenario: 'seats-full',
    }),

    // ── Roles at Meridian: four identities, ONE scenario. The rows differ
    //    because RLS answers differently per identity — that's the demo. ─────
    definePersona({
      id: 'enterprise-admin',
      label: 'Owner · Meridian (approver)',
      group: 'Roles at Meridian',
      identity: { email: 'enterprise-admin@personas.local', org: 'meridian', orgRole: 'owner' },
      scenario: 'meridian-full',
    }),
    definePersona({
      id: 'meridian-producer',
      label: 'Producer · Meridian (review queue)',
      group: 'Roles at Meridian',
      identity: { email: 'meridian-producer@personas.local', org: 'meridian', orgRole: 'producer' },
      scenario: 'meridian-full',
    }),
    definePersona({
      id: 'meridian-crew',
      label: 'Crew · Meridian (submitter)',
      group: 'Roles at Meridian',
      identity: { email: 'meridian-crew@personas.local', org: 'meridian', orgRole: 'crew' },
      scenario: 'meridian-full',
    }),
    definePersona({
      id: 'meridian-client',
      label: 'Client viewer · Meridian',
      group: 'Roles at Meridian',
      identity: { email: 'meridian-client@personas.local', org: 'meridian', orgRole: 'client-viewer' },
      scenario: 'meridian-full',
    }),

    // ── Onboarding ───────────────────────────────────────────────────────────
    definePersona({
      id: 'new-owner-step-2',
      label: 'New owner · mid-onboarding',
      group: 'Onboarding',
      identity: { email: 'new-owner-step-2@personas.local', org: 'first-light', orgRole: 'owner' },
      scenario: 'wizard-step-2',
    }),

    // ── One identity, two worlds: SAME email, different scenario ────────────
    definePersona({
      id: 'founders-day-0',
      label: 'Founder · day zero',
      group: 'One identity, two worlds',
      identity: { email: 'founder@personas.local', org: 'gaffer', orgRole: 'owner' },
      scenario: 'org-empty',
    }),
    definePersona({
      id: 'founders-year-1',
      label: 'Founder · year one',
      group: 'One identity, two worlds',
      identity: { email: 'founder@personas.local', org: 'gaffer', orgRole: 'owner' },
      scenario: 'org-established',
    }),

    // ── Fresh starts ─────────────────────────────────────────────────────────
    definePersona({
      id: 'empty-state',
      label: 'New org · empty state',
      group: 'Fresh starts',
      identity: { email: 'empty-state@personas.local', org: 'blank-slate', orgRole: 'owner' },
      scenario: 'empty-state',
    }),
  ],

  seed: async (scenario, ctx) => {
    const run = seeds[scenario]
    if (!run) throw new Error(`[playground] unknown scenario '${scenario}'`)
    await run(ctx)
  },
})
