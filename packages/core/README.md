# @alias-is/core

Switch between test users on the same page. The server handler takes a Fetch
`Request` and returns a `Response`. Use it with your own UI, a browser test
or the [Next.js overlay](https://github.com/owfie/alias/tree/main/packages/next).

Use the [v0.1.0 installation instructions](https://github.com/owfie/alias#use-alias-in-your-app) to install the release packages together.

## Mount the handler

```ts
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

Route `GET` and `POST` under `/api/__alias__/*` to these functions on your
app's origin. Pass the original headers and forward **every** `Set-Cookie`
header separately. For local development set `NODE_ENV=development` on the Node.js server along with `ALIAS_ENABLED=true` and a
random server-only `ALIAS_SECRET` of at least 16 characters.

## Switch from the browser

```js
async function changeUser(personaId) {
  const base = '/api/__alias__'
  const state = await fetch(base + '/state')
  if (!state.ok) throw new Error('Alias is unavailable')
  const { intentToken } = await state.json()
  const result = await fetch(base + (personaId ? '/switch' : '/exit'), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-alias-intent': intentToken },
    body: JSON.stringify({ personaId, route: location.pathname }),
  })
  if (!result.ok) throw new Error('Could not change user')
  location.reload()
}

await changeUser('owner') // Call changeUser() to restore the original session.
```

In this example the app reads the unsigned `alias-mock-session` cookie to
select fixture UI. Never trust it for authorization. See the
[vanilla Node example](https://github.com/owfie/alias/tree/main/examples/vanilla)
for the complete request and rendering path.

## Connect your own auth

An `AuthAdapter` implements four operations.

- `ensureIdentity` resolves or creates a test account.
- `mintSession` returns the cookies your app already understands.
- `captureSession` collects the current session cookies for restoration.
- `clearSession` expires the adapter's cookies on exit.

Optionally supply `identifyActor` for audit records. Alias calls the config's
`seed` hook after resolving the identity and before minting a session. Scope
seeds to that fixture and make them safe to repeat.

Keep this handler on localhost or behind access controls on an isolated
test deployment. Anyone with access can request a persona. Use the guarded
HTTP handler for external requests. Low-level pipeline functions assume
their caller has already checked access.

[Alias documentation](https://github.com/owfie/alias#readme)
