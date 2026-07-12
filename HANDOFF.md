# HANDOFF — session notes for whoever picks this up next

_Last updated: 2026-07-06. v0 is complete, pushed, and CI is green._

## State

- **Repo:** `github.com/owfie/alias` (private), branch `main`, clean tree.
  CI (`.github/workflows/ci.yml`) passes end-to-end in ~7.5 min: build →
  typecheck → unit (45) → Supabase stack → adapter integration → Playwright
  (6 specs) → prod-gate/bundle checks.
- **Everything in the v0 spec's Definition of Done is met.** The §10 e2e
  suite is the executable proof (`e2e/specs/alias.spec.ts`).
- **Local quirks of THIS machine** (why config looks the way it does):
  - Another Supabase project ("form") occupies the default 54xxx ports, and
    something occupies :3000 → playground runs on **:3210**, stack on
    **553xx** (`examples/playground/supabase/config.toml`).
  - Local Supabase CLI is **1.165** (brew); CI uses **latest 2.x**. Behavior
    differences we already hit are in FRICTION.md — read it before touching
    the stack setup.
- Dev login: `dev@backlot.local` / `backlot-dev`. `pnpm dev` from the root
  boots everything (copies `.env.example` → `.env.local` if missing).

## Todos, in order

1. **Claim the npm scope.** Registry has zero `@alias-is/*` packages and no
   `alias` user, but org availability needs a logged-in check at
   npmjs.com → Add Organization. If taken: pick ONE alternate scope, rename
   across `packages/*/package.json`, README, and imports in one commit.
2. **Upgrade to Supabase CLI 2.x locally** and re-verify. Should let us
   delete the Kong-restart hack in
   `examples/playground/scripts/db-reset.mjs`. Careful: the "form" project
   on this machine also uses the brew CLI — coordinate before upgrading.
3. **`doctor` preflight script** (biggest FRICTION cluster): check Docker up,
   ports free, `.env.local` present, stack healthy, dev-user login works.
   Wire it into `pnpm dev` failure paths.
4. ~~**Dev-mode 404 warning for the route mount.**~~ Done 2026-07-06: the
   overlay warns once in dev when `GET {basePath}/state` 404s, covering both
   the `%5F_alias__` folder trap and a missing server-side `ALIAS_ENABLED`.
   Verified live in the playground (both causes + StrictMode dedup).
5. **Publish pipeline** (after 1): changesets or manual `pnpm publish -r`
   dry-run; `"files"` and exports maps are already publish-ready.
6. **Auth.js adapter** (`@alias-is/adapter-authjs`) — phase 2 starts here; it
   validates the `ensureIdentity → mintSession` reduction on a second
   provider. Self-signed session encode + cookie chunking. Nothing
   provider-specific may enter `@alias-is/core`.
7. **Coverage view** (one route × N personas side-by-side). The pro-plan
   billing bug (see FRICTION 2026-07-06) is the motivating exhibit;
   `performSwitch` + headless render is the substrate.
8. **Repo visibility**: flip when ready —
   `gh repo edit owfie/alias --visibility public`.

## Gotchas for the next session

- The route handler folder MUST stay named `src/app/api/%5F_alias__/` —
  renaming it to `__alias__` silently unregisters the route (App Router
  private-folder rule).
- `packages/next/src/overlay/overlay.css.ts` is **generated** (gitignored);
  `pnpm build` in `packages/next` regenerates it from `overlay.scss`. If
  typecheck fails on a fresh clone with "cannot find overlay.css.js", run
  the build once.
- The `"use client"` banner survives tsup only because `client.ts` is its own
  entry with a `banner` AND stays an external module edge from `index` — see
  `packages/next/tsup.config.ts` before touching the build.
- e2e is deliberately serial (`workers: 1`) and stateful; `00-warmup.spec.ts`
  must keep sorting first (dev-mode compile warmup for CI).
- Migration files must carry explicit `GRANT`s — CLI 2.x images don't
  auto-grant, and service_role bypasses RLS but not table ACLs.
