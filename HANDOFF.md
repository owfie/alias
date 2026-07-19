# HANDOFF — session notes for whoever picks this up next

_Last updated: 2026-07-18. Polish & Depth sprint: Phases 0, 1a, 2 shipped.
**1b's design-independent half shipped 2026-07-18** (uncommitted working
tree): de-filmed copy, functional two-step picker + `states:` schema axis,
failed-switch error surface, eager hotkey bridge. The Figma round now owes
only visuals/motion on top of working behavior._

## Shipped 2026-07-18 (working tree, not yet committed)

- **`states:` axis** — `PersonaState { id, label, scenario }` on
  `definePersona` (shorthand `scenario:` stays). Decision the spec left
  implicit: with `states` and no base `scenario`, the FIRST state is the
  default, so Enter on a persona never lands on unseeded data. New
  `resolvePersonaState()` + `ACTIVE_STATE_COOKIE` in core; `stateId` flows
  through switch/callsheet/enter ops and the call-sheet token.
- **Two-step picker in `Overlay.tsx`** per ux-brief §5 keyboard model:
  Enter = immediate switch (current state if re-selecting), → / `n states ›`
  = state step, persona token in input, Backspace/Esc pop, step-scoped
  search, `Change state ›` action while active, current-state row marked.
- **De-filmed copy** everywhere in product UI (`You` / `Switching…` /
  `Copy preview link` / `Link copied ✓` / `Back to yourself` /
  `Switches are logged`, real env-name badge). `rolling`→`switching`,
  `SlateMark`→`AliasMark` (glyph unchanged for now — Figma round owns it).
- **Error surface** (FRICTION med): failed switch/exit/callsheet → warn
  toast anchored at the chip (panel closed) or banner under the input
  (panel open), Retry + dismiss, chip warn tint until acknowledged;
  `--alias-warn` + the two §6 motion tokens added to `overlay.scss`.
- **Hotkey bridge** (FRICTION low): tiny always-mounted listener in
  `client.ts` records ⌘⇧A presses in `overlaySignal` (context.ts) before the
  lazy chunk + `/state` are ready; overlay replays on mount. Bridge sits
  OUTSIDE the Suspense boundary (inside it would never commit pre-load).
- **Playground personas collapsed** per the naming rule: `Trial user`, `Pro`
  (Expired card / All seats filled — one org `sunset`; both scenarios fully
  reset it, halcyon retired), `Owner`/`Producer`/`Crew`/`Client viewer`,
  `New owner`, `Founder` (Day zero / Year one), `New org`. Lab sets updated
  (`twelve` = 12 switchable states across 9 personas; `long` got oversized
  state labels too). e2e uses `switchToState()` for state targets; NOTE
  `/^Pro\b/` not `/^Pro/` (matches "Producer").
- **Verified**: 67 unit tests, workspace typecheck, all 9 e2e specs,
  prod-gate/bundle check, lab build — all green locally.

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

1. **Phase 1b — the remaining (design-owed) half.** The behavior below is
   DONE (see "Shipped 2026-07-18"); what's left needs the Figma round:
   - **Visual pass** over chip/panel/two-step/error surfaces against the lab
     (`pnpm dev:lab`) stress set — typography, spacing, S-CHIP/S-PANEL/S-ERR
     refinement. The error surface exists functionally; its copy taxonomy
     (S-ERR-01…05 per class) is still the single-message generic form.
   - **Motion** (§6): container morphs chip↔panel↔state-step, text roll,
     shimmer. The two spring tokens are already declared in `overlay.scss`;
     the current implementation has no morph animations yet.
   - **Empty first-run state** (U12) exists as plain copy (`No personas yet`
     + docs link) — needs its designed teaching state.
   - **Session awareness** (S-PANEL-14/15, U21/U22): detection `match`
     predicate + backprop snippet generation — post-design eng, untouched.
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
