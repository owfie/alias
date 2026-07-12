# HANDOFF — session notes for whoever picks this up next

_Last updated: 2026-07-12. Polish & Depth sprint: Phases 0, 1a, 2 shipped;
1b (overlay visual pass) awaits the Figma round._

## State

- **Repo:** `github.com/owfie/alias` (private), branch `main`, clean tree.
  CI: build → typecheck → unit (54) → overlay-lab build → Supabase stack →
  adapter integration → Playwright (**9 specs**, 3 suites) → prod-gate/bundle
  checks.
- **Scope renamed** `@alias/*` → `@alias-is/*` (2026-07-12). Registry showed
  no `@alias-is` packages and no `alias-is` user; **the npm org still needs a
  logged-in claim at npmjs.com before publish.**
- **New packages/apps this sprint:**
  - `packages/adapter-mock` (`@alias-is/adapter-mock`) — in-memory adapter,
    latency/failure injection; the provider-neutrality proof.
  - `examples/overlay-lab` (**:3220**, `pnpm dev:lab`, no Docker) — overlay
    iteration lab: persona-set/latency/failure/env toggles via cookies,
    light/dark/hostile host pages, scss watch (`build-css.mjs --watch`) with
    HMR via a from-source webpack alias (CI builds the lab to keep it honest).
  - Backlot depth: 5 roles enforced by RLS, onboarding wizard
    (server-persisted), approval chain (crew→producer→owner), invoices, seat
    limits, 11 personas in 5 groups. See `docs/*.md` (with screenshots).
- Docs discipline landed: `ROADMAP.md`, `CONTRIBUTING.md` (docs-in-same-PR
  rule), per-package READMEs, `docs/` one-pagers.
- **Local quirks of THIS machine** (unchanged): another Supabase project
  ("form") holds the default 54xxx ports and :3000 → playground runs :3210,
  stack 553xx; prod-gate uses :3105; the lab uses :3220. Local Supabase CLI is
  1.165 (brew), CI uses latest 2.x — read FRICTION.md before touching stack
  setup.
- Dev login: `dev@backlot.local` / `backlot-dev`. `pnpm dev` boots everything.

## Todos, in order

1. **Phase 1b — overlay polish.** Design pass happens in Figma against the
   lab (`pnpm dev:lab`; toggles cover 3/12/40 personas, grouped/flat, long
   labels, in-flight, failure, env badge, hostile hosts). Known must-fix from
   FRICTION: a failed switch has **no visible error state**, and the hotkey is
   dead until the lazy chunk mounts.
   **New scope decided 2026-07-12** (spec'd in `docs/ux-brief.md` §5–§6):
   - **Film vocabulary retired from product UI** — plain copy only (`You` /
     `Switching…` / `Copy preview link` / `Back to yourself`; full table in
     ux-brief §5 + README). Film theme stays demo-only (Backlot). Code rename
     in `Overlay.tsx` + e2e strings ships with the 1b implementation.
   - **Two-step picker**: persona step → state step (scenario), replacing the
     flat list that conflated who × which state. Keyboard model + frame IDs
     in ux-brief §5. **Naming rule**: persona labels are user types only
     (`Pro`, `Founder`); state descriptors live in the state step — needs the
     `states:` axis in `definePersona` (schema change, ships with 1b impl;
     collapses the playground's label-encoded pairs). Enter on a persona
     always switches immediately; → opens the state step.
   - **Session awareness** (spec'd, eng post-1b): detection — if the real
     session matches a persona, the panel says so (S-PANEL-14); backprop —
     undocumented sessions offer `Copy persona snippet` / `Copy agent prompt`
     (S-PANEL-15); the overlay never writes files.
   - **Motion spec** (Agentation-inspired container morphs, two spring
     tokens) in ux-brief §6.
   - **Figma**: reference node
     `figma.com/design/ZnxYOe6dgCGmh7uKiF0jCE/Alias?node-id=1-11` (Agentation
     screenshot). The official Figma MCP (`https://mcp.figma.com/mcp`, user
     scope) is registered in Claude Code, but the **Starter plan caps MCP at
     6 tool calls/month — exhausted 2026-07-12** (write tools blocked too).
     Scaffolds live in `docs/design/`: `state-sheet.html` (every S-CHIP /
     S-PANEL / S-ERR frame, real tokens + personas, labeled per the canvas
     map) and `motion-proto.html` (live §6 spring prototype). Into Figma:
     import the state sheet via the html.to.design plugin, or upgrade to
     Figma Professional (200 MCP calls/day) and build natively via MCP.
2. **Claim the npm org `alias-is`** (logged-in npmjs.com → Add Organization),
   then dry-run the publish pipeline (`pnpm publish -r --dry-run`; `files` +
   exports maps are ready; READMEs are npm-facing now).
3. **Supabase CLI 2.x locally** → should delete the Kong-restart hack in
   `examples/playground/scripts/db-reset.mjs` (coordinate with the "form"
   project sharing the brew CLI).
4. **`doctor` preflight script** (biggest FRICTION cluster) — see ROADMAP.
5. **Repo visibility flip** when ready:
   `gh repo edit owfie/alias --visibility public`.

## Gotchas for the next session

- Everything in the 2026-07-06 list still stands: `%5F_alias__` folder naming,
  generated `overlay.css.ts`, the tsup client-banner edge, serial e2e with
  `00-warmup.spec.ts` first, explicit migration GRANTs.
- **New this sprint:**
  - PostgREST **bulk inserts null out missing keys instead of applying column
    defaults** — seed helpers must spell defaults out (see `setProjects` /
    `setChangeRequests` in `src/lib/seeds.ts`).
  - RLS UPDATE policies must repeat their role predicate on **both** USING and
    WITH CHECK — permissive policies OR independently across the two (the
    approval-chain policies in `20260712000000_roles_and_flows.sql` are the
    reference).
  - Seed errors reach the overlay as a masked 500; the truth is in the dev
    server console.
  - The lab's env-badge toggle mutates `process.env.ALIAS_ENV` around the
    delegated handler call — lab-only, never copy it.
  - Fixed-UUID cast users live in `supabase/seed.sql`; seeds attribute
    approval-chain rows to them via `CAST` in `src/lib/seeds.ts`. The adapter
    reconciles them by email, so pre-seeding ≡ first switch.
  - Two supabase stacks run on this machine — `docker` commands must target
    `supabase_*_playground`, not the "form" project's containers.
