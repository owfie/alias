# @alias-is/next

Next.js App Router bindings for [alias](https://github.com/owfie/alias) — view
your running app as any user, in any state, without logging out. Ships the
route handler, `<AliasProvider>`, and the `<AliasSwitcher>` overlay (Shadow
DOM, zero style bleed, tree-shaken out of production builds).

## Install (three files)

```bash
pnpm add @alias-is/next @alias-is/adapter-supabase   # or @alias-is/adapter-mock
```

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

```ts
// app/api/%5F_alias__/[...op]/route.ts   → serves /api/__alias__/*
// The %5F prefix matters: a plain __alias__ folder is App-Router-private and
// silently registers no route.
import { createAliasHandler } from '@alias-is/next'
import config from '@/alias.config'

export const { GET, POST } = createAliasHandler(config)
```

```ts
// alias.config.ts
import { defineAliasConfig, definePersona } from '@alias-is/next'
import { supabaseAdapter } from '@alias-is/adapter-supabase'

export default defineAliasConfig({
  adapter: supabaseAdapter(),
  personas: [
    definePersona({
      id: 'trial-day-13',
      label: 'Trial user · day 13 · no card',
      identity: { email: 'trial-day-13@personas.local', orgRole: 'member' },
      scenario: 'trial-13-no-card',
    }),
  ],
  seed: async (scenario, ctx) => {
    /* idempotent, identity-scoped, server-only */
  },
})
```

Set `ALIAS_ENABLED=true`, `NEXT_PUBLIC_ALIAS_ENABLED=true`, and an
`ALIAS_SECRET` (≥16 chars), press **⌘⇧A**, and switch. The swap survives real
middleware, RSCs, and row-level security because the adapter mints a genuine
provider session — nothing is mocked at the component boundary.

In production the handler returns 404 and the overlay is dead-code-eliminated
from the bundle; there is no override. Environment contract and full security
model: the [root README](https://github.com/owfie/alias#readme).

`<AliasProvider>` options: `corner`, `hotkeyCode`, `basePath`,
`onPersonaChange` (default is a full reload).
