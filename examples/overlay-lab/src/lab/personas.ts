import { definePersona, type Persona } from '@alias-is/next'

function p(
  id: string,
  label: string,
  opts: { group?: string; role?: string; scenario?: string } = {},
): Persona {
  return definePersona({
    id,
    label,
    group: opts.group,
    identity: { email: `${id}@personas.local`, orgRole: opts.role },
    scenario: opts.scenario,
  })
}

const three: Persona[] = [
  p('director', 'Director · full access', { role: 'owner' }),
  p('line-producer', 'Line producer · approvals queue', { role: 'producer', scenario: 'mid-season' }),
  p('day-player', 'Day player · read-only', { role: 'crew' }),
]

const twelve: Persona[] = [
  p('trial-day-13', 'Trial · day 13 · no card', { group: 'Billing states', role: 'owner', scenario: 'trial-13' }),
  p('expired-card', 'Pro · expired card', { group: 'Billing states', role: 'admin', scenario: 'dunning' }),
  p('seats-full', 'Pro · all seats filled', { group: 'Billing states', role: 'admin', scenario: 'seats-full' }),
  p('studio-owner', 'Owner · Meridian Studios', { group: 'Roles', role: 'owner', scenario: 'rich' }),
  p('producer', 'Producer · Meridian Studios', { group: 'Roles', role: 'producer', scenario: 'rich' }),
  p('crew', 'Crew · Meridian Studios', { group: 'Roles', role: 'crew', scenario: 'rich' }),
  p('client-viewer', 'Client viewer · Meridian Studios', { group: 'Roles', role: 'client-viewer', scenario: 'rich' }),
  p('new-owner-step-2', 'New owner · onboarding step 2', { group: 'Onboarding', role: 'owner', scenario: 'wizard-2' }),
  p('new-owner-step-3', 'New owner · onboarding step 3', { group: 'Onboarding', role: 'owner', scenario: 'wizard-3' }),
  p('founder-day-0', 'Founder · day zero', { group: 'Fresh starts', role: 'owner', scenario: 'empty' }),
  p('founder-year-1', 'Founder · year one', { group: 'Fresh starts', role: 'owner', scenario: 'established' }),
  p('empty-org', 'New org · empty state', { group: 'Fresh starts', role: 'owner', scenario: 'empty' }),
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
    { group: 'Contractually oversized labels from enterprise reality', role: 'producer', scenario: 'rich' },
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
