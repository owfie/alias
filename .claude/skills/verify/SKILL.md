---
name: verify
description: How to run and observe the alias playground for runtime verification of package changes.
---

# Verifying alias changes at the playground surface

The overlay/handler surface is the playground app (`examples/playground`).
The user's own stacks hold :3000 and :3210 — use a spare port (e.g. 3311)
so you never collide with a running dev session.

## Recipe

1. Rebuild the package under test first — the playground consumes built
   `dist/`, not `src/`: `cd packages/next && pnpm build`.
2. Launch just the Next dev server (no Supabase needed for overlay-only
   checks — `GET {basePath}/state` reads config + env, never the DB):
   `cd examples/playground && pnpm exec next dev --port 3311`
   `.env.local` already sets `ALIAS_ENABLED` / `NEXT_PUBLIC_ALIAS_ENABLED` /
   `ALIAS_SECRET`. Shell env vars override `.env.local` (useful for
   probing, e.g. `ALIAS_ENABLED=false pnpm exec next dev …`).
3. Warm the route with `curl -L http://localhost:3311/` before driving a
   browser — first dev-mode compile is slow.
4. Drive with Playwright from `e2e/node_modules` (import
   `/…/e2e/node_modules/@playwright/test/index.mjs` by absolute path from a
   scratchpad script — bare specifier won't resolve outside `e2e/`).
   Use `waitUntil: 'load'`, NOT `networkidle` — dev-mode HMR keeps the
   connection busy and networkidle times out.
5. The overlay lives in a shadow root: query via
   `document.querySelector('[data-alias-host]').shadowRoot`.

## Gotchas

- Simulating the missing-route trap: `git mv src/app/api/%5F_alias__
  src/app/api/__alias__` — the dev server picks up the rename without a
  restart. **Always rename it back.**
- Anything reaching `performSwitch`/seed needs the Supabase stack:
  `pnpm stack:ensure` in the playground (ports 553xx on this machine).
- Dev login: `dev@polynomial.local` / `polynomial-dev`.
