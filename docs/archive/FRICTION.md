> Archived design notes. The [current README](../../README.md) describes the released product.

# FRICTION.md — dogfooding log

One line per papercut: date · what hurt · severity (high/med/low). This file is
the v0.1 roadmap and the first honest marketing copy.

- 2026-07-05 · App Router treats `__alias__/` as a **private folder** (leading `_`), so the spec'd mount path silently registers no route; the folder must be named `%5F_alias__` to serve `/api/__alias__/*`. Cost an hour of "why is state 404". Consider shipping a `create-alias-route` codemod or documenting louder. · high
- 2026-07-05 · `supabase db reset` (CLI 1.x) restarts the auth container and **Kong keeps a stale DNS entry**, so every `/auth/v1/*` call 502s ("invalid response from upstream") until Kong restarts. Wrapped in `scripts/db-reset.mjs`; revisit after CLI 2.x upgrade. · high
- 2026-07-05 · Port collisions with other local Supabase stacks (54322) and other dev servers (3000) — playground now pins 553xx/3210, but first-boot pain for anyone running two projects. A doctor script could preflight this. · med
- 2026-07-05 · Preserving `"use client"` through tsup/esbuild requires a per-entry banner plus keeping the client entry as an external module edge from `index`; easy to regress silently (overlay would just vanish). Bundle test covers the prod side only. · med
- 2026-07-05 · pnpm 10 blocks dependency postinstall scripts by default (esbuild), failing the first build until `pnpm.onlyBuiltDependencies` is set. · low
- 2026-07-05 · "Day 13 of 14" seed math was off by one (ceil of `now + 1 day` = day 14); trial-day fixtures want an explicit convention: `trial_ends_at = now + (TOTAL − DAY + 1) days`. · low
- 2026-07-06 · Supabase CLI 1.x and 2.x differ on **default table privileges** for migration-created tables: local 1.165 auto-granted broadly, CI's 2.x granted nothing — even service_role got 42501 (it bypasses RLS, not ACLs). Migrations must carry explicit `grant` statements; a lint for grant-less `create table` in migrations would prevent the whole class. · high
- 2026-07-06 · Dogfooding win worth recording: a visual pass over personas caught the billing page falling through to the trial view for `pro` orgs — exactly the class of bug the persona sweep exists to catch. Phase-2 Coverage view would have caught it on day one. · med
- 2026-07-05 · The `.env.example` → `.env.local` copy is a hidden step; `ensure-stack.mjs` now does it, but `next dev` without it fails with an unhelpful supabase-js "missing URL" error. · low
- 2026-07-12 · The overlay hotkey is dead until the lazy overlay chunk mounts — keystrokes before the chip renders are silently lost, and automated tests must wait for the chip before pressing ⌘⇧A. Cost ~10 min of Playwright timeout confusion in the lab. Consider a tiny always-mounted hotkey listener that defers to the lazy chunk. · low
- 2026-07-12 · A failed switch has NO visible error state — the overlay resets to idle with only a console.warn, so an injected adapter failure looks identical to a no-op. Found while building the lab's failure toggle; overlay polish pass should design the error surface. · med
- 2026-07-12 · PostgREST **bulk inserts null out missing keys instead of applying column defaults** when other rows in the batch carry them — seeds with optional fields (`client_visible`, `body`) hit not-null violations. Fix: make defaults explicit in the seed helper. A seed-authoring trap worth documenting in the seed contract. · med
- 2026-07-12 · Seed failures surface to the overlay as a masked 500 ("alias internal error"); the real error only exists in the server console. Cost a server restart to see it (the stale dev server predated the session). A dev-only error detail passthrough on the switch response would have made it one glance. · med
