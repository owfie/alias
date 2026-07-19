import { definePersona, type Persona, type PersonaState } from '@alias-is/next'

function p(
  id: string,
  label: string,
  opts: { group?: string; role?: string; scenario?: string; states?: PersonaState[] } = {},
): Persona {
  return definePersona({
    id,
    label,
    group: opts.group,
    identity: { email: `${id}@personas.local`, orgRole: opts.role },
    scenario: opts.scenario,
    states: opts.states,
  })
}

const three: Persona[] = [
  p('director', 'Director', { role: 'owner' }),
  p('line-producer', 'Line producer', { role: 'producer', scenario: 'mid-season' }),
  p('day-player', 'Day player', { role: 'crew' }),
]

// Naming rule (§5): labels are user types; state descriptors live on the
// states axis. 12 switchable states across 9 personas — the grouped set.
const twelve: Persona[] = [
  p('trial-user', 'Trial user', {
    group: 'Billing states',
    role: 'owner',
    states: [{ id: 'day-13-no-card', label: 'Day 13 · no card', scenario: 'trial-13' }],
  }),
  p('pro', 'Pro', {
    group: 'Billing states',
    role: 'admin',
    states: [
      { id: 'expired-card', label: 'Expired card', scenario: 'dunning' },
      { id: 'seats-full', label: 'All seats filled', scenario: 'seats-full' },
    ],
  }),
  p('studio-owner', 'Owner', { group: 'Roles', role: 'owner', scenario: 'rich' }),
  p('producer', 'Producer', { group: 'Roles', role: 'producer', scenario: 'rich' }),
  p('crew', 'Crew', { group: 'Roles', role: 'crew', scenario: 'rich' }),
  p('client-viewer', 'Client viewer', { group: 'Roles', role: 'client-viewer', scenario: 'rich' }),
  p('new-owner', 'New owner', {
    group: 'Onboarding',
    role: 'owner',
    states: [
      { id: 'step-2', label: 'Onboarding · step 2', scenario: 'wizard-2' },
      { id: 'step-3', label: 'Onboarding · step 3', scenario: 'wizard-3' },
    ],
  }),
  p('founder', 'Founder', {
    group: 'Fresh starts',
    role: 'owner',
    states: [
      { id: 'day-zero', label: 'Day zero', scenario: 'empty' },
      { id: 'year-one', label: 'Year one', scenario: 'established' },
    ],
  }),
  p('empty-org', 'New org', { group: 'Fresh starts', role: 'owner', scenario: 'empty' }),
]

const flat: Persona[] = twelve.map(({ group: _group, ...rest }) => definePersona({ ...rest }))

const DEPARTMENTS = ['Production', 'Camera', 'Sound', 'Art department', 'Editorial']
const ROLES = ['owner', 'admin', 'producer', 'crew']
const forty: Persona[] = Array.from({ length: 40 }, (_, i) => {
  const dept = DEPARTMENTS[i % DEPARTMENTS.length]!
  const role = ROLES[i % ROLES.length]!
  return p(`unit-${String(i + 1).padStart(2, '0')}`, `${dept} · unit member ${i + 1} · ${role}`, {
    group: dept,
    role,
    scenario: i % 3 === 0 ? 'rich' : 'empty',
  })
})

const long: Persona[] = [
  p(
    'enterprise-emea-owner',
    'Enterprise workspace owner · Meridian Pictures International Holdings B.V. (EMEA) · delegated approvals, finance, and compliance',
    { group: 'Contractually oversized labels from enterprise reality', role: 'owner', scenario: 'rich' },
  ),
  p(
    'co-production-supervisor',
    'Co-production post supervisor · "The Longest Working Title A Studio Has Ever Greenlit: Part II" · shared-cut review only',
    {
      group: 'Contractually oversized labels from enterprise reality',
      role: 'producer',
      states: [
        {
          id: 'shared-cut-week-40',
          label: 'Week 40 · shared cut locked, color pending, music temp only',
          scenario: 'rich',
        },
        {
          id: 'shared-cut-week-41',
          label: 'Week 41 · everything above, plus a legal hold on reel three',
          scenario: 'rich',
        },
      ],
    },
  ),
  p(
    'external-counsel-viewer',
    'External counsel (read-only viewer) · privileged & confidential · access expires with engagement letter §4.2(b)',
    { group: 'Contractually oversized labels from enterprise reality', role: 'client-viewer', scenario: 'empty' },
  ),
  ...twelve.slice(0, 9),
]

export const personaSets = { three, twelve, forty, flat, long }
export type SetName = keyof typeof personaSets
export const DEFAULT_SET: SetName = 'twelve'
