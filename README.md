# alias

**Your app, as anyone.**

alias is a drop-in Next.js devtool that lets you view your running app *as any
user, in any state, on any screen* — instantly, without logging out and
re-navigating. Swap the active user/role/data scenario in place; the same route
re-renders as that persona through **real** middleware, RBAC, **row-level
security**, and React Server Components.

Faking a JWT client-side is trivial. Making a swap survive *server-rendered
auth* — genuine middleware, RSCs, provider verification, and database-level
RLS — is the actual product. Storybook mocks at the component boundary and
never touches your real app; alias mints a **genuine provider session** and
lets your entire stack do what it always does. When you switch personas here,
the rows coming back from Postgres change, because the database knows who you
are now.

## The core primitive: a persona

A `persona` is a first-class, portable object:

```
auth identity + role/entitlements + data scenario
```

Everything — the switcher, deep links, seeding, audit — is built on it.

## Install (three files, two packages)

```bash
pnpm add @alias-is/next @alias-is/adapter-supabase
```

**1. Wrap your root layout:**

```tsx
// app/layout.tsx
import { AliasProvider, AliasSwitcher } from '@alias-is/next'

export default function RootLayout({ children }) {
  return (
    <AliasProvider>
      {children}
      <AliasSwitcher />   {/* renders null unless alias is enabled */}
    </AliasProvider>
  )
}
```

**2. Mount the route handler** (note the `%5F` folder-name prefix — App Router
treats plain `_`-prefixed folders as private and would not register the route):

```ts
// app/api/%5F_alias__/[...op]/route.ts   → serves /api/__alias__/*
import { createAliasHandler } from '@alias-is/next'
import config from '@/alias.config'

export const { GET, POST } = createAliasHandler(config)
```

**3. Define your cast:**

```ts
// alias.config.ts
import { defineAliasConfig, definePersona } from '@alias-is/next'
import { supabaseAdapter } from '@alias-is/adapter-supabase'

export default defineAliasConfig({
  adapter: supabaseAdapter({ /* url/keys read from env */ }),
  personas: [
    definePersona({
      id: 'trial-day-13',
      label: 'Trial user · day 13 · no card',
      identity: { email: 'trial-day-13@personas.local', orgRole: 'member' },
      scenario: 'trial-13-no-card',
    }),
  ],
  seed: async (scenario, ctx) => {
    // ctx: { userId, orgId?, email } — the RESOLVED identity.
    // CONTRACT: idempotent (runs on EVERY switch), scoped to ctx, server-only.
    await seeds[scenario]?.(ctx)
  },
})
```

Set the env vars (below), press **⌘⇧A**, and switch.

## Vocabulary — one layer, plain

One plain vocabulary everywhere: the words in code are the words in the UI.
The product describes itself in clear, descriptive language — no metaphors to
decode. (The demo app is **Polynomial**, a Linear-style issue tracker —
a fictional product, not the product's voice.)

| Concept (code)                                     | UI term / copy        |
|----------------------------------------------------|-----------------------|
| `persona`                                          | Persona               |
| persona registry / switcher                        | Personas (panel), "Switch persona" |
| `scenario` (named seed state)                      | Scenario ("state" in helper copy)  |
| `scene` = `route + persona + scenario` (deep link) | **Preview link**      |
| one route × N personas (phase 2)                   | **Coverage**          |
| visual regression (phase 2)                        | Visual regressions    |
| per-build diff digest (phase 2)                    | Build digest          |
| staging/preview env                                | badge shows the real env name (`local`, `preview`, …) |
| the logo mark                                      | the alias mark        |

Config keys and TS types use the left column only. Legacy film terms
(Stand-in, Cast, Setup, Call sheet, Rolling…, Dailies, Continuity, Slate)
are retired from product UI as of 2026-07-12; `Overlay.tsx` ships the plain
copy (`You` / `Switching…` / `Copy preview link` / `Back to yourself`) as of
2026-07-18. The film-themed Backlot demo app was replaced by Polynomial
(Linear-style issue tracker) on 2026-07-19.

## Environment contract

| Var                             | Required | Purpose                                             |
|---------------------------------|----------|-----------------------------------------------------|
| `ALIAS_ENABLED`                 | yes      | Master switch; must be exactly `"true"`.            |
| `NEXT_PUBLIC_ALIAS_ENABLED`     | yes      | Client gate; enables DCE of the overlay.            |
| `ALIAS_SECRET`                  | yes      | Encrypts `__alias_return`; signs call-sheet tokens. |
| `NEXT_PUBLIC_SUPABASE_URL`      | yes      | Local stack URL in dev.                             |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes      | Standard client key.                                |
| `SUPABASE_SERVICE_ROLE_KEY`     | yes      | Admin API + seeds. **Server-only.**                 |
| `VERCEL_ENV` / `NODE_ENV`       | auto     | Environment gating.                                 |

`ALIAS_ENV=staging` may additionally classify a self-hosted box (where
`NODE_ENV=production`) as staging. It can never override `VERCEL_ENV=production`.

## Security model

This tool mints sessions and swaps auth cookies, so every gate is hard:

- **Default off.** Nothing activates unless `ALIAS_ENABLED === 'true'`.
- **Never production.** Environment resolved from `VERCEL_ENV`/`NODE_ENV`;
  refused unless ∈ {development, preview, staging}. In production the handler
  returns **404** (inert even if deployed) *and* the overlay is tree-shaken
  out of the client bundle. No prod override exists.
- **Server-only service key.** `SUPABASE_SERVICE_ROLE_KEY` never reaches a
  client bundle — CI greps every built client asset for it.
- **Return cookie** `__alias_return` is httpOnly and JWE-encrypted
  (`ALIAS_SECRET`); exit always restores *you*, never the previous persona,
  and fails closed to logged-out on tamper.
- **Same-origin + intent.** Mutating ops require a short-lived signed intent
  token minted for `<AliasProvider>`; cross-origin requests are refused.
- **Signed call-sheet tokens** with a short TTL (default 15 min); expired or
  malformed tokens are rejected; routes must be same-app paths.
- **Audit everything.** Every mint and exit emits
  `{ ts, actor, action, personaId, scenario, route, env }` to `onAudit`
  (default: structured console line).
- **Fixture users only.** Personas must use the reserved email domain
  (`@personas.local`, configurable); they are tagged
  `app_metadata.alias = true`; alias never mints sessions for identities that
  could belong to real end users.

## The adapter interface

All adapters reduce to *“produce cookies the provider's own middleware
accepts.”* The `ensureIdentity → mintSession` split is load-bearing:

```ts
interface AuthAdapter {
  ensureIdentity(persona, ctx): Promise<Identity>      // idempotent, self-healing
  mintSession(identity, persona, ctx): Promise<SessionArtifacts>  // REAL session
  captureSession(req): SessionArtifacts | null         // for exit-to-self
  clearSession(): SessionArtifacts
}
```

`@alias-is/adapter-supabase` performs a real server-side password grant *through
`@supabase/ssr`'s own cookie writer*, so names, chunking, and encoding always
match whatever version your app runs. Nothing provider-specific lives in
`@alias-is/core` — Auth.js and Clerk adapters are the designed next steps.

## Run the playground (Polynomial)

Requires Docker and the [Supabase CLI](https://supabase.com/docs/guides/cli).

```bash
pnpm install
pnpm dev          # builds packages, boots the local stack, starts Next
```

Sign in at http://localhost:3210 as `dev@polynomial.local` / `polynomial-dev`, open
the **Board**, press **⌘⇧A**, and watch the page change identity in place —
different rows coming back from Postgres per persona.

```bash
pnpm playground:reset   # canonical DB reset (migrations + seed)
pnpm test               # unit tests
pnpm e2e                # Playwright suite (§10 of the spec, executable)
pnpm check:prod-gate    # prod build is inert + bundle-clean
```

## Dogfooding rules (house rules, enforced socially)

1. **No one logs out/in manually to view a role.** If you had to, that's a bug
   or a missing persona — add one instead of hand-mutating data.
2. **PRs carry preview links.** Every PR that touches persona-visible UI
   includes preview links for each affected persona (see the PR template).
3. **Every papercut gets a line in [FRICTION.md](./FRICTION.md)** — date, what
   hurt, severity. That file is the v0.1 roadmap.

## Repository layout

```
packages/core              @alias-is/core — pipeline, guards, audit, types
packages/next              @alias-is/next — handler, provider, switcher overlay
packages/adapter-supabase  @alias-is/adapter-supabase
packages/adapter-mock      @alias-is/adapter-mock — in-memory adapter, zero setup
examples/playground        Polynomial: Next 15 + Supabase local stack dogfood app
examples/overlay-lab       overlay iteration lab on the mock adapter (:3220)
e2e                        Playwright specs
docs/                      one-pager feature specs
```

See [ROADMAP.md](./ROADMAP.md) for what's now / next / later / explicitly-not,
and [CONTRIBUTING.md](./CONTRIBUTING.md) for house rules — the load-bearing
one: a PR that changes behavior updates the relevant doc in the same PR.

> npm note: the bare name `alias` is taken; packages are scoped `@alias-is/*`.
> If that scope is unavailable at publish time, pick one scope and use it
> consistently. There is deliberately no global `alias` bin (shell builtin).
