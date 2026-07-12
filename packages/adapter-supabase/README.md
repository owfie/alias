# @alias-is/adapter-supabase

The Supabase adapter for [alias](https://github.com/owfie/alias). It performs
a real server-side password grant through `@supabase/ssr`'s own cookie writer,
so cookie names, chunking, and encoding always match whatever version your app
runs — your middleware, RSCs, and **row-level security** see a genuine
session, and the rows coming back from Postgres change with the persona.

```bash
pnpm add @alias-is/next @alias-is/adapter-supabase
```

```ts
import { supabaseAdapter } from '@alias-is/adapter-supabase'

supabaseAdapter({
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,          // defaults to these envs
  anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY, // SERVER-ONLY
  personaEmailDomain: 'personas.local',               // reserved fixture domain
  ensureMembership: async ({ admin, persona, userId }) => {
    // optional app hook: upsert org/membership rows; return { orgId }
  },
})
```

What it does per switch:

- `ensureIdentity` — creates or reconciles a **fixture** GoTrue user via the
  admin API (rotating per-run password, `app_metadata.alias = true`). It
  refuses emails outside the reserved persona domain, so it can never mint a
  session for an identity that could belong to a real end user.
- `mintSession` — `signInWithPassword` through `@supabase/ssr`, returning the
  exact cookies your app's middleware expects.
- `captureSession`/`clearSession` — preserve and restore *your* session across
  switches (exit always returns to you, never a previous persona).

The service-role key stays server-side; the alias CI greps every built client
asset to prove it. Peer deps: `@supabase/ssr >=0.5`, `@supabase/supabase-js
>=2.45`. Security model: the
[root README](https://github.com/owfie/alias#readme).
