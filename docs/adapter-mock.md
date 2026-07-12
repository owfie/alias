# Mock adapter (`@alias-is/adapter-mock`)

One in-memory `AuthAdapter`: sessions are a single readable cookie
(`alias-mock-session=<personaId>`), identities are derived deterministically
from the persona spec, and nothing touches a provider or database. Options
inject latency (in-flight states), failure (error states), and the audited
actor email. Promoted from `packages/core/test/helpers.ts`'s `makeFakeAdapter`.

Why it exists: it's the fastest possible "try alias" path, the substrate for
the [overlay lab](./overlay-lab.md), and a standing architectural proof — if
the full pipeline (guards, intent tokens, switch/exit, audit, call sheets)
runs on this adapter, `@alias-is/core` contains nothing provider-specific.

Security posture: intentionally none of its own. The env gates above it
(default-off, production 404 + DCE) still apply; the adapter itself never
verifies anything and must not guard real sessions.

Spec: `packages/adapter-mock/src/index.ts` (~100 lines). Tests:
`packages/adapter-mock/test/mock.test.ts`.
