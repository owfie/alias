# Alias with plain Node.js

Run these commands from the repository root with Node 22+ and pnpm.

```sh
pnpm install
pnpm --filter 'vanilla^...' build
pnpm --filter vanilla dev
```

Open [workspace billing](http://127.0.0.1:3230). You start as a member. Switch to **Owner** to see the next invoice, then **Viewer** to lose access. **Back to yourself** restores the original member cookie.

[server.mjs](./server.mjs) mounts `createAliasHandler` from `@alias-is/core` at `/api/__alias__/*`. With a Fetch-compatible router on Node, pass the original `Request` to `GET` or `POST` and return the `Response` directly. If you translate the response, preserve each `Set-Cookie` header separately.

The dev script loads [dev.env](./dev.env) to enable Alias in development. This loopback demo generates a temporary secret at startup. Its mock cookie is unsigned. Only the demo reads it to select fixture content. A real app needs an adapter that creates sessions its own auth middleware accepts.

## Drive it from a test or agent

Run this function in the page's browser context, for example with Playwright's `page.evaluate`. Same-origin fetch shares the page's cookies. Node's standalone fetch would need a cookie jar.

```js
async function changePersona(personaId) {
  const base = '/api/__alias__'
  const state = await fetch(base + '/state')
  if (!state.ok) throw new Error('Alias unavailable')
  const { intentToken } = await state.json()
  const result = await fetch(base + (personaId ? '/switch' : '/exit'), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-alias-intent': intentToken },
    body: JSON.stringify({ personaId, route: location.pathname }),
  })
  if (!result.ok) throw new Error(await result.text())
}

await page.goto('http://127.0.0.1:3230/')
await page.evaluate(changePersona, 'owner')
try {
  await page.reload()
  await page.getByText('Next invoice · $120').waitFor()
} finally {
  await page.evaluate(changePersona, null)
  await page.reload()
}
```

Use a separate browser context for each parallel test. Reload or invalidate your app's session cache after each switch.
