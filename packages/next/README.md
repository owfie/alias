# @alias-is/next

Switch test users without leaving the current page. The
[Alias](https://github.com/owfie/alias) overlay works with Next.js App
Router and React 19. The example below uses Supabase SSR sessions.

Use the [v0.1.0 installation instructions](https://github.com/owfie/alias#use-alias-in-your-app) to install the release packages together.

## Add the overlay

Inside the root layout, wrap your page content with `AliasProvider` and
mount `AliasSwitcher` once.

```tsx
// app/layout.tsx
import { AliasProvider, AliasSwitcher } from '@alias-is/next'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AliasProvider>
          {children}
          <AliasSwitcher />
        </AliasProvider>
      </body>
    </html>
  )
}
```

## Define test users

```ts
// alias.config.ts
import { defineAliasConfig } from '@alias-is/next'
import { supabaseAdapter } from '@alias-is/adapter-supabase'

export default defineAliasConfig({
  adapter: supabaseAdapter(),
  personas: [
    { id: 'owner', label: 'Owner', identity: { email: 'owner@personas.local', orgRole: 'owner' } },
    { id: 'guest', label: 'Guest', identity: { email: 'guest@personas.local', orgRole: 'guest' } },
  ],
})
```

## Mount the server route

```ts
// app/api/%5F_alias__/[...op]/route.ts
import { createAliasHandler } from '@alias-is/next'
import config from '../../../../alias.config'

export const { GET, POST } = createAliasHandler(config)
```

Keep the literal `%5F` in the folder name. This lets App Router register
`/api/__alias__/*` instead of treating the folder as private. If your app
uses `src/app`, put the config under `src/` too.

## Enable locally

Configure the [Supabase adapter](https://github.com/owfie/alias/tree/main/packages/adapter-supabase)
with an isolated test project and a server-only service role key. Add
`ALIAS_ENABLED=true`, `NEXT_PUBLIC_ALIAS_ENABLED=true` and a random server-only
`ALIAS_SECRET` of at least 16 characters in `.env.local`. Restart Next.js.
Press **⌘⇧A** or **Ctrl+Shift+A** and select a user.

The provider accepts `corner`, `hotkeyCode`, `basePath` and `onPersonaChange`.
By default the page reloads after a switch. A custom callback must refresh
the session and clear stale app data. Pass it from a Client Component.

Leave both flags unset in production to omit the overlay and disable the
handler. Protect any shared test deployment independently. Everyone with
access can switch identities.
