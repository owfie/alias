import { defineAliasConfig, definePersona } from '@alias-is/next'
import { supabaseAdapter } from '@alias-is/adapter-supabase'
import { ensureOrgMembership, seeds } from '@/lib/seeds'

export default defineAliasConfig({
  adapter: supabaseAdapter({
    // url/keys read from env (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
    // SUPABASE_SERVICE_ROLE_KEY — the latter never leaves the server).
    ensureMembership: ensureOrgMembership,
  }),

  // Naming rule (§5): a persona label names a USER TYPE, nothing else. State
  // descriptors (`Day 13 · no card`, `Year one`) live on the states axis.
  personas: [
    // ── Billing states ───────────────────────────────────────────────────────
    definePersona({
      id: 'trial-user',
      label: 'Trial user',
      group: 'Billing states',
      // solo trial founder
      identity: { email: 'trial-day-13@personas.local', org: 'trial-co', orgRole: 'owner' },
      states: [{ id: 'day-13-no-card', label: 'Day 13 · no card', scenario: 'trial-13-no-card' }],
    }),
    definePersona({
      id: 'pro',
      label: 'Pro',
      group: 'Billing states',
      // One identity; both billing states re-seed the same org (each scenario
      // fully resets billing/projects/teammates/invoices, so they commute).
      identity: { email: 'pro@personas.local', org: 'sunset', orgRole: 'admin' },
      states: [
        { id: 'expired-card', label: 'Expired card', scenario: 'expired-card' },
        { id: 'seats-full', label: 'All seats filled', scenario: 'seats-full' },
      ],
    }),

    // ── Roles at Meridian: four identities, ONE scenario. The rows differ
    //    because RLS answers differently per identity — that's the demo. ─────
    definePersona({
      id: 'enterprise-admin',
      label: 'Owner',
      group: 'Roles at Meridian',
      identity: { email: 'enterprise-admin@personas.local', org: 'meridian', orgRole: 'owner' },
      scenario: 'meridian-full',
    }),
    definePersona({
      id: 'meridian-producer',
      label: 'Lead',
      group: 'Roles at Meridian',
      identity: { email: 'meridian-producer@personas.local', org: 'meridian', orgRole: 'lead' },
      scenario: 'meridian-full',
    }),
    definePersona({
      id: 'meridian-crew',
      label: 'Member',
      group: 'Roles at Meridian',
      identity: { email: 'meridian-crew@personas.local', org: 'meridian', orgRole: 'member' },
      scenario: 'meridian-full',
    }),
    definePersona({
      id: 'meridian-client',
      label: 'Guest',
      group: 'Roles at Meridian',
      identity: { email: 'meridian-client@personas.local', org: 'meridian', orgRole: 'guest' },
      scenario: 'meridian-full',
    }),

    // ── Onboarding ───────────────────────────────────────────────────────────
    definePersona({
      id: 'new-owner',
      label: 'New owner',
      group: 'Onboarding',
      identity: { email: 'new-owner-step-2@personas.local', org: 'first-light', orgRole: 'owner' },
      states: [{ id: 'mid-onboarding', label: 'Mid-onboarding · step 2', scenario: 'wizard-step-2' }],
    }),

    // ── One identity, two worlds: SAME email, flipped by state ──────────────
    definePersona({
      id: 'founder',
      label: 'Founder',
      group: 'One identity, two worlds',
      identity: { email: 'founder@personas.local', org: 'gaffer', orgRole: 'owner' },
      states: [
        { id: 'day-zero', label: 'Day zero', scenario: 'org-empty' },
        { id: 'year-one', label: 'Year one', scenario: 'org-established' },
      ],
    }),

    // ── Fresh starts ─────────────────────────────────────────────────────────
    definePersona({
      id: 'empty-state',
      label: 'New workspace',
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
