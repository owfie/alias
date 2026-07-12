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
    definePersona({
      id: 'trial-day-13',
      label: 'Trial user · day 13 · no card',
      group: 'Billing states',
      identity: { email: 'trial-day-13@personas.local', org: 'trial-co', orgRole: 'member' },
      scenario: 'trial-13-no-card',
    }),
    definePersona({
      id: 'enterprise-admin',
      label: 'Enterprise admin · Meridian',
      group: 'Billing states',
      identity: { email: 'enterprise-admin@personas.local', org: 'meridian', orgRole: 'owner' },
      scenario: 'enterprise',
    }),
    definePersona({
      id: 'expired-card',
      label: 'Pro · expired card',
      group: 'Billing states',
      identity: { email: 'expired-card@personas.local', org: 'sunset', orgRole: 'admin' },
      scenario: 'expired-card',
    }),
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
