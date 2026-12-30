# @alias-is/adapter-mock

Try [Alias](https://github.com/owfie/alias) with a local fixture cookie.
Switch between users without a database, auth provider or login screen.

Use the [v0.1.0 installation instructions](https://github.com/owfie/alias#use-alias-in-your-app) to install the release packages together.

```ts
import { createAliasHandler } from '@alias-is/core'
import { mockAdapter } from '@alias-is/adapter-mock'

const adapter = mockAdapter()
export const { GET, POST } = createAliasHandler({
  adapter,
  personas: [
    { id: 'owner', label: 'Owner', identity: { email: 'owner@personas.local' } },
    { id: 'guest', label: 'Guest', identity: { email: 'guest@personas.local' } },
  ],
})
```

Follow the [handler setup](https://github.com/owfie/alias/tree/main/packages/core)
or run the [Node example](https://github.com/owfie/alias/tree/main/examples/vanilla).

When you switch to Owner, the adapter writes `alias-mock-session=owner`.
Your app must read that cookie and select the matching fixture.
**Anyone can edit this cookie.** Use it for local UI development and tests
only. It provides no access control and leaves existing auth providers alone.

## Test a slow or failing switch

```ts
const slow = mockAdapter({ latencyMs: 400 })
const failing = mockAdapter({ failWith: 'Provider unavailable' })
```

`latencyMs` adds a delay to each of `ensureIdentity` and `mintSession`.
`failWith` makes `mintSession` throw. Each adapter records method calls in
`adapter.log.calls` for test assertions. You can also set `cookieName` to avoid
a collision or `actorEmail` to label the starting session in audit events.
