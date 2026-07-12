# @alias-is/adapter-mock

An in-memory [alias](https://github.com/owfie/alias) auth adapter. It runs the
full persona-switching pipeline — switcher overlay, route handler, intent
tokens, audit, exit-to-self — with **no auth provider and no database**. The
"session" is one readable cookie, `alias-mock-session=<personaId>`.

Use it to try alias in five minutes, to iterate on UI against the overlay, or
to test pipeline integrations. It is also the proof that `@alias-is/core` is
provider-neutral: nothing in the pipeline knows this adapter is fake.

**It provides zero security.** Nothing verifies the cookie. The alias
environment gates (default-off, hard production refusal) still sit above it,
but don't ship this adapter in an app whose sessions matter — its job is to
stand in for a provider, not to be one.

## Install

```bash
pnpm add @alias-is/next @alias-is/adapter-mock
```

## Usage

```ts
// alias.config.ts
import { defineAliasConfig, definePersona } from '@alias-is/next'
import { mockAdapter } from '@alias-is/adapter-mock'

export default defineAliasConfig({
  adapter: mockAdapter(),
  personas: [
    definePersona({
      id: 'trial-day-13',
      label: 'Trial user · day 13 · no card',
      identity: { email: 'trial-day-13@personas.local', orgRole: 'member' },
    }),
  ],
})
```

Mount the handler and provider as usual (see the
[root README](https://github.com/owfie/alias#install-three-files-two-packages)),
set `ALIAS_ENABLED=true`, `NEXT_PUBLIC_ALIAS_ENABLED=true`, and an
`ALIAS_SECRET`, and switch away.

## Options

```ts
mockAdapter({
  latencyMs: 800,          // delay ensureIdentity/mintSession — see in-flight UI states
  failWith: 'boom',        // make mintSession throw — exercise error paths
  actorEmail: 'me@dev',    // what the audit trail reports for a non-persona session
  cookieName: 'my-cookie', // if the default collides
})
```

The returned adapter also exposes `log.calls` (e.g.
`['ensureIdentity:trial-day-13', 'mintSession:trial-day-13']`) for assertions
in tests.

When you're ready to switch against a real provider — genuine middleware,
RSCs, and row-level security — swap in `@alias-is/adapter-supabase`. The
config shape doesn't change.
