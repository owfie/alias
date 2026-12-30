# @alias-is/adapter-supabase

Give [Alias](https://github.com/owfie/alias) test users real Supabase sessions.
Your middleware, server-rendered pages and row-level security policies see
the signed-in fixture user.

Use an isolated Supabase project with email and password sign-in enabled.
Keep Alias behind access controls or on localhost. Anyone who can use the
handler can sign in as a configured persona.

Use the [v0.1.0 installation instructions](https://github.com/owfie/alias#use-alias-in-your-app) to install the release packages together.

## Configure the server

```ts
import { createAliasHandler } from '@alias-is/core'
import { supabaseAdapter } from '@alias-is/adapter-supabase'

export const { GET, POST } = createAliasHandler({
  adapter: supabaseAdapter(),
  personas: [{
    id: 'owner',
    label: 'Owner',
    identity: { email: 'owner@personas.local', orgRole: 'owner' },
  }],
})
```

Mount the [Fetch handler](https://github.com/owfie/alias/tree/main/packages/core)
or use the [Next.js integration](https://github.com/owfie/alias/tree/main/packages/next).
In addition to the Alias environment variables, supply these on the server.

| Environment variable | Adapter option |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `url` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `anonKey` |
| `SUPABASE_SERVICE_ROLE_KEY` | `serviceRoleKey` |

**Keep the service role key server-only.** Never point this adapter at a
production project. Reserve `@personas.local` exclusively for fixtures.
If you set `personaEmailDomain`, reserve that domain too. The adapter finds
users by email, creates missing accounts and rotates the fixture password
on each switch. It refuses existing users unless their server-controlled
`app_metadata.alias` is `true`. It signs in through `@supabase/ssr` using the default
Supabase session cookie convention.

## Match your app's permissions

`orgRole` sets a field in app metadata. If your policies read an organization
membership table, supply `ensureMembership({ admin, persona, userId, email })`
to `supabaseAdapter`. Upsert the fixture membership and return `{ orgId }`
for the scenario seed. See the
[playground config](https://github.com/owfie/alias/blob/main/examples/playground/src/alias.config.ts)
and [seed functions](https://github.com/owfie/alias/blob/main/examples/playground/src/lib/seeds.ts).
