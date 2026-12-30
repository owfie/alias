# Alias

**Switch test users without leaving the page.** See the same project as an owner, a member and a guest. Reproduce a billing state like an expired card. When you’re done, go back to your original session.

[Try the interactive demo](https://alias.is/) · [Next.js setup](packages/next) · [Plain Node example](examples/vanilla) · [Release files](https://github.com/owfie/alias/releases)

## Try it locally

Use Node.js 22+ and pnpm. This example runs without an auth provider or database.

```sh
git clone https://github.com/owfie/alias.git
cd alias
pnpm install
pnpm dev:demo
```

Open [localhost billing](http://127.0.0.1:3230). Choose **Owner** to see the invoice, **Viewer** to lose billing access, then **Back to yourself** to restore your member session. The server renders each view from a mock cookie.

To try the Next.js picker with the same mock adapter, run `pnpm dev:lab` and open [the lab](http://localhost:3220). Press **⌘⇧A** or **Ctrl+Shift+A**.

## Use Alias in your app

Choose a server integration and an adapter. Alias v0 works with same-origin HTTP and cookie-based sessions. The server needs a Node environment. Your frontend can use any framework.

| What you need | Use |
| --- | --- |
| An in-app picker with search, states and preview links | [Next.js App Router and React 19](packages/next) |
| Your own UI or a browser test | [Fetch handler in core](packages/core) and the [HTML example](examples/vanilla/index.html) |
| Local UI fixtures with no provider | [Mock adapter](packages/adapter-mock). Your app must read the test cookie. |
| Real Supabase SSR sessions and database policies | [Supabase adapter](packages/adapter-supabase) with an isolated test project |
| Another cookie-based auth system | Implement [four adapter methods](packages/core#connect-your-own-auth) using your session code. |

Install the v0.1.0 release files together with npm. Include core in the same command so the other packages can resolve it. For the mock example run

```sh
release=https://github.com/owfie/alias/releases/download/v0.1.0
npm install "$release/alias-is-core-0.1.0.tgz" "$release/alias-is-adapter-mock-0.1.0.tgz"
```

In a Next.js App Router project using Supabase SSR, run

```sh
release=https://github.com/owfie/alias/releases/download/v0.1.0
npm install "$release/alias-is-core-0.1.0.tgz" "$release/alias-is-next-0.1.0.tgz" \
  "$release/alias-is-adapter-supabase-0.1.0.tgz" @supabase/ssr @supabase/supabase-js
```

### Mount the handler

```ts
// On your server. For Next.js use app/api/%5F_alias__/[...op]/route.ts
import { createAliasHandler } from '@alias-is/core'
import { mockAdapter } from '@alias-is/adapter-mock'

export const { GET, POST } = createAliasHandler({
  adapter: mockAdapter(),
  personas: [
    { id: 'owner', label: 'Owner', identity: { email: 'owner@personas.local' } },
    { id: 'guest', label: 'Guest', identity: { email: 'guest@personas.local' } },
  ],
})
```

Route `/api/__alias__/*` to these functions. Pass the Fetch `Request` and return the `Response` with all its `Set-Cookie` headers. Keep the literal `%5F` in the Next.js folder name so the router registers the route. Add the [Next.js overlay](packages/next#add-the-overlay) or [call the handler from your frontend](packages/core#switch-from-the-browser).

Enable locally with `NODE_ENV=development`, `ALIAS_ENABLED=true` and a **server-only** `ALIAS_SECRET` of at least 16 characters. Generate a random value with `openssl rand -hex 32`. For the Next.js overlay, also set `NEXT_PUBLIC_ALIAS_ENABLED=true` and restart the dev server.

The mock adapter writes `alias-mock-session=owner` or `guest`. It only changes what your app explicitly renders from that cookie. For a real provider session, follow the [Supabase setup](packages/adapter-supabase). Apps that store roles in membership tables must supply their own membership hook.

## Reproduce a state

A persona describes **who** is signed in. A state describes **what data** to prepare. For example, test an expired card and a seat limit with the same Pro account.

```ts
import { definePersona } from '@alias-is/core'

const pro = definePersona({
  id: 'pro',
  label: 'Pro',
  identity: { email: 'pro@personas.local', orgRole: 'admin' },
  states: [
    { id: 'expired', label: 'Expired card', scenario: 'past-due' },
    { id: 'full', label: 'All seats filled', scenario: 'seats-full' },
  ],
})
```

Add `pro` to `personas`. Supply a server-side `seed(scenario, { userId, orgId, persona })` hook to write the fixture data. It runs on **every** switch with a scenario. Keep writes repeatable and scoped to isolated fixtures. The default is the persona’s `scenario`, or its first state if omitted. See the [working config](examples/playground/src/alias.config.ts) and [seed functions](examples/playground/src/lib/seeds.ts).

In the picker, Enter switches immediately. Use → to choose a state. **Copy preview link** creates a signed link to the route, persona and state. Opening it runs the switch again. It does not snapshot a database or preserve unsaved form edits.

## Browser tests and agents

A test or agent can use the same API as the picker. From the page, GET `/api/__alias__/state`, then POST `{ personaId, stateId? }` to `/api/__alias__/switch` with the returned `intentToken` in `x-alias-intent`. Reload, assert the UI and POST to `/api/__alias__/exit` with a fresh intent to restore the starting session. See the [Playwright example](examples/vanilla#drive-it-from-a-test-or-agent).

Cookies are shared across tabs. Use separate browser contexts and distinct fixtures for parallel tests that write data.

## Development only

- **Anyone with access to the handler can become a configured persona.** Keep it on localhost or behind independent access controls on a private test deployment. Never connect production data. Intent tokens do not authorize a developer.
- The handler is off by default. It returns 404 in production and unknown environments. `VERCEL_ENV` takes precedence. For an isolated self-hosted preview or staging server, explicitly set `ALIAS_ENV=preview` or `staging`. Leave both enable flags unset in production to also omit the Next.js overlay from the build.
- The mock cookie is unsigned. Never use it for access control. The Supabase adapter rotates fixture passwords. Reserve its email domain for test users and keep the service role key server-only.
- The first switch saves your original session cookies in an encrypted, HTTP-only return cookie for up to eight hours. Exit restores the saved cookies if available. A provider session can still expire. Exit does not undo seed writes.
- Treat preview links as credentials. They expire after 15 minutes by default. Share privately and keep secrets out of routes. Switches and exits emit audit records to the server console or your `onAudit` callback.

## Explore the full example

With Docker and the Supabase CLI 2.109.1 installed, run `pnpm dev`. Sign in to [Polynomial](http://localhost:3210) with the local fixture `dev@polynomial.local` / `polynomial-dev`. Open the board and compare **Member** with **Guest**. The same query returns fewer issues under the guest’s row-level security policies.

[Contributing](CONTRIBUTING.md) · [v0 scope](ROADMAP.md) · [MIT license](LICENSE)
