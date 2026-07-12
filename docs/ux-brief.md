# UX brief — the overlay, the platform, and the canvas map

_For the Figma exploration round (Phase 1b and beyond). Written 2026-07-12
against the shipped code; every "today" claim below is verified against
`packages/next/src/overlay/Overlay.tsx` and the lab._

## 0. Why this document

The founding thesis is that **interface quality is distribution**: the overlay
is the product for the first thirty seconds of every user's experience. This
brief does three things: (1) draws the line between what belongs in the
overlay and what belongs in a future `app.alias.is` platform, (2) enumerates
the user stories each surface must serve, and (3) specifies the Figma canvas
map — every state and flow, named and numbered, so design work maps 1:1 to
code and to lab screenshots.

Iterate against the lab, not the playground: `pnpm dev:lab` (:3220, no
Docker). The lab's control strip changes what the *server* serves — persona
sets (3/12/40/flat/long-labels), adapter latency (in-flight state), failure
injection, env badge — because the overlay takes no props for content; it
knows only what `GET /state` returns. Host-page variants (light/dark/hostile)
are routes.

## 1. What the overlay is today (verified anatomy)

Two elements inside a Shadow DOM host, portal-rendered, fixed to a corner
(default bottom-right), monochrome film-brand palette, themeable only via
`--alias-*` custom properties on the host.

**The chip** (launcher): slate (clapperboard) mark + label + optional badge.
- Label: `Cast` (as yourself) → persona label (active) → `Rolling…`
  (in-flight).
- Active persona adds a clap-stripe edge and the env badge (`local` /
  `Backlot`).

**The panel** (command palette, ⌘⇧A): search combobox → grouped listbox
(rows: label + role chip + scenario tag) → footer (`Exit to self` — disabled
as yourself, `Copy call sheet` → `Copied ✓`, env badge, "switches are
logged"). Full keyboard model: arrows, Enter, Escape, focus trap, focus
returns to chip.

**States that exist in code but render NOTHING** — the invisible-state debt,
all confirmed in `Overlay.tsx`:
1. **Misconfigured / disabled** (`/state` 404s): overlay renders nothing;
   only a dev console warning. (FRICTION 2026-07-06 → partially fixed with
   the warn; still invisible on-page.)
2. **Failed switch/exit**: phase resets to idle silently; an injected
   provider failure is indistinguishable from a no-op. (FRICTION 2026-07-12.)
3. **Clipboard unavailable**: call-sheet URL goes to `console.info`.
4. **Pre-mount hotkey**: ⌘⇧A before the lazy chunk mounts is silently lost.
   (FRICTION 2026-07-12.)
5. **Zero-persona cast**: panel shows the search-miss copy ("No stand-ins
   match.") — wrong message for a fresh install.
6. **Cache-lib nudge** (React Query/SWR/Apollo detected without
   `onPersonaChange`): console-only.

These six are the core of the 1b design scope: the overlay currently has no
way to say *no, and here's why* — only *yes* or silence.

## 2. Design principles (derived from the product spec)

1. **The overlay is an instrument, not an app.** Everything in it serves
   "become someone else without losing my place" in seconds. Anything that
   needs a second screenful belongs to the platform.
2. **Config is the source of truth.** Personas are code (`alias.config.ts`).
   The overlay *renders* the cast; it never edits it. No CRUD in the overlay,
   ever — the platform may *visualize* config but the repo owns it.
3. **Trust is visible.** You always know who you are (chip), where you are
   (env badge), and that it's recorded ("switches are logged"). Exit to self
   is sacred and always one action away. Failure states must be as designed
   as success states — a tool that swaps auth sessions cannot fail silently.
4. **Two vocabularies, never blurred.** Code/API stays plain (`persona`,
   `scenario`, `callSheet`); the UI wears the film brand (Stand-in, Cast,
   Setup, Call sheet, Rolling…, Backlot, the Slate mark). The brand table in
   the root README is the contract.
5. **Keyboard-first, motion-optional.** The palette pattern is the spine;
   `prefers-reduced-motion` already disables the roll animation — keep parity
   for anything new.
6. **Never production.** No design affordance may imply a prod override
   exists. The env badge is informational, not a switch.

## 3. The dividing line: overlay vs `app.alias.is`

**Rule of thumb: the overlay is in-context and ephemeral; the platform is
cross-context and persistent.** The overlay answers "what does the app look
like as X, right now, on my machine?" The platform answers "what does the app
look like across the whole cast, across builds, for the whole team?"

| Concern | Overlay (in-app) | Platform (app.alias.is) |
|---|---|---|
| Switch / exit / in-flight | ✦ core | — |
| Cast browsing & search | ✦ (list, groups, roles, scenario tags) | ✦ registry view: full metadata, seed docs, config provenance |
| Scenario as a second axis | ✦ opportunity: swap Setup without changing identity | ✦ matrix view (identity × scenario) |
| Call sheets | ✦ mint + copy for the current scene | ✦ manage: active links, TTLs, revocation, redemption log |
| Env awareness | ✦ badge | ✦ environment bindings (which Backlot/preview URLs) |
| Errors & diagnostics | ✦ inline, actionable, dev-facing | ✦ historical (which switches failed, when, why) |
| Audit | ✦ one-line hint only | ✦ the actual trail: every mint/exit, filterable |
| Coverage (route × cast) | link out only | ✦ core — the grid, the pro-plan-bug catcher |
| Continuity (visual diff / persona) | — | ✦ per-build regression |
| Dailies (build digest) | — | ✦ digest + notifications |
| Team, projects, tokens | — | ✦ |
| Onboarding / evaluation | ✦ empty-cast state teaches next step | ✦ sandbox demo on the mock adapter — try alias before installing |
| PR integration | — | ✦ call sheets in PR template → rendered checks |

**Explicitly not, either surface** (aligned with ROADMAP): persona editing UI
(config-as-code), any prod override, MCP (deferred), a hosted auth provider.
The platform never holds your service keys — Coverage/Continuity consume CI
artifacts (screenshots captured where the keys already live), not live
credentials.

**Platform posture note:** the overlay + packages stay the free OSS wedge;
the platform is the team surface (shared call sheets, Coverage, audit,
Dailies). Design the seam so the overlay is *complete without the platform* —
platform affordances appear as enhancements (e.g. "Open in Coverage" appears
only when a project is linked), never as holes.

## 4. User stories

Tagged **[O]** overlay, **[P]** platform, **[O→P]** seam. ✅ = shipped &
e2e-covered today; 🎨 = needs design (1b candidates); 🔭 = platform
exploration.

**Identity & switching**
- U1 ✅ [O] As a dev, I press ⌘⇧A and become any persona in seconds without
  losing my route or scroll context.
- U2 ✅ [O] I always know who I'm being (chip label + stripe) and where
  (env badge) — even with the panel closed.
- U3 ✅ [O] I can always return to *myself* in one action; exit restores my
  exact session, never a previous persona.
- U4 🎨 [O] When a switch **fails**, I see what failed (provider, seed,
  network, expired intent) and what to do, without opening a console.
  Design the error taxonomy — see §5, `S-ERR-*`.
- U5 🎨 [O] When alias is wired wrong (route mount 404, missing server
  flag), the overlay *tells me on the page* in dev instead of vanishing.
- U6 ✅ [O] I can find one persona in a 40-strong cast by typing any part of
  its label, role, scenario, or group.
- U7 🎨 [O] I can re-become one of my last few personas without searching
  (recents/pinned — worth exploring, cheap to cut).
- U8 🎨 [O] I can change the *Setup* (scenario) without changing who I am —
  the founders pair generalized. Today two personas fake this axis; explore
  a real second axis in the panel.

**Call sheets & sharing**
- U9 ✅ [O] I can copy a call sheet for exactly what I'm looking at
  (route + persona + scenario) and paste it into a PR.
- U10 🎨 [O] When the clipboard is blocked, I still get the URL visibly.
- U11 🔭 [P] As a reviewer, I open a call-sheet link and *am* that persona on
  that route with zero setup; as a lead I can see and revoke live links.

**Onboarding & trust**
- U12 🎨 [O] On a fresh install with zero personas, the panel teaches the
  next step (a definePersona snippet pointer), not "No stand-ins match."
- U13 ✅ [O] I can see that switches are audited (footer hint); 🔭 [P] as a
  lead I can browse the audit trail (who minted what, where, when).
- U14 🔭 [P] As an evaluating dev, I can play with a live sandbox (mock
  adapter) before installing anything.

**Cross-cast insight (the platform's reason to exist)**
- U15 🔭 [P] As a PM/designer/QA, I see one route rendered as the whole cast
  side-by-side (Coverage) and spot the persona whose view is broken — the
  pro-plan billing bug (FRICTION 2026-07-06) is the motivating exhibit.
- U16 🔭 [P] As a team, each build tells us which personas' views changed
  (Dailies) and flags visual regressions per persona (Continuity).
- U17 🔭 [P] As a new hire, the Cast registry documents every product state
  that matters, with the seed that produces it.
- U18 🔭 [O→P] From the overlay, "Open in Coverage" takes the current route
  into the grid; from the platform, every cell deep-links back via call sheet.

**Accessibility & resilience (cross-cutting)**
- U19 ✅ [O] Full keyboard operation; ✅ reduced-motion parity; 🎨 audit the
  ARIA story for the new states (error/live regions for `Rolling…`/failure).
- U20 🎨 [O] The hotkey works from first paint (pre-mount buffer — an eng
  fix, but design should assume it).

## 5. The canvas map — Figma file structure

One Figma file, five pages. Frames named `S-<AREA>-<NN> <name>` so lab
screenshots, e2e assertions, and design frames share a vocabulary.

### Page 1 · `Overlay / States` (the matrix — 1b core)

**Chip row** (one frame per state, both light & dark host):
- `S-CHIP-01 hidden` (disabled/misconfigured — today: nothing; explore a
  dev-only ghost?)
- `S-CHIP-02 self` (`Cast`)
- `S-CHIP-03 active` (persona label + stripe + badge)
- `S-CHIP-04 rolling`
- `S-CHIP-05 error` 🎨 new — post-failure chip (transient shake? persistent
  warn tint until acknowledged?)
- `S-CHIP-06 long-label` (truncation behavior, from the lab's long set)

**Panel matrix** (rows × content variants):
- `S-PANEL-01 default-12-grouped` · `S-PANEL-02 flat` · `S-PANEL-03 forty`
  (scroll) · `S-PANEL-04 long-labels` · `S-PANEL-05 search-miss` ·
  `S-PANEL-06 empty-cast` 🎨 (U12 first-run teaching state) ·
  `S-PANEL-07 rolling` · `S-PANEL-08 copied` ·
  `S-PANEL-09 clipboard-fallback` 🎨 (U10) ·
  `S-PANEL-10 as-persona` (Exit enabled, current row marked)

**Error taxonomy** 🎨 (U4/U5) — one frame per class, each needs copy + a
recovery affordance:
- `S-ERR-01 wiring` (route 404 / server flag — dev-only, on-page)
- `S-ERR-02 provider` (mint failed — retry)
- `S-ERR-03 seed` (scenario threw — show scenario id; dev sees detail)
- `S-ERR-04 network` (offline/timeout — retry)
- `S-ERR-05 intent-expired` (auto-refresh, only surfaced if refresh fails)
- Decide the *pattern* once: inline banner in panel vs chip-anchored toast.
  Constraint: must work with the panel closed (switch fires after close).

### Page 2 · `Overlay / Flows` (connector-linked frame sequences)
- `F-01 switch` chip → panel → row enter → rolling → reload-as-persona
- `F-02 exit` (incl. disabled state as self)
- `F-03 callsheet` mint → copied → paste-in-PR → **redeem in fresh browser**
  (the wow moment — storyboard it end to end)
- `F-04 failure` switch → error surface → retry → success (design the loop,
  not just the state)
- `F-05 first-run` install → empty cast → first persona → first switch
- `F-06 scenario-swap` 🎨 (U8 exploration: same identity, new Setup)

### Page 3 · `Overlay / Contexts & theming`
- Corners (4), light/dark/hostile hosts (lab routes), env badge variants
  (`local` / `Backlot`), `--alias-*` host-theming demo (one branded host),
  reduced-motion notes, small-viewport behavior (panel on a 13" laptop with
  devtools open — the *actual* dev viewport).

### Page 4 · `Backlot / Coverage map` (current app states as a grid)
The 11 personas × 6 routes (`/projects`, `/approvals`, `/approvals/[id]`,
`/team`, `/settings/billing`, `/settings/invoices`, `/onboarding`) as a
screenshot matrix. This page is double-duty: it documents the demo app AND is
the first honest mock of the platform's Coverage grid (U15). Existing
captures in `docs/img/` seed it; empty cells are themselves information
(client-viewer × approvals = upsell-free nothing — RLS at work).

### Page 5 · `Platform / app.alias.is` (exploration)
- `IA-01` sitemap: Project → **Coverage · Cast · Call sheets · Dailies ·
  Continuity · Audit · Settings**
- Wireframes: `P-01 Coverage grid` (route picker × cast columns; cell =
  screenshot + diff badge; click-through = call sheet), `P-02 Cast registry`
  (persona card: identity, scenario, seed source link, "where used"),
  `P-03 Call sheets` (active links, TTL countdown, revoke, redemption log),
  `P-04 Audit trail`, `P-05 Dailies digest` (email/Slack card), `P-06
  sandbox onboarding` (mock-adapter demo before install).
- Constraint to honor in every wireframe: the platform consumes **artifacts
  and tokens**, never your service keys.

## 6. Opportunities ranked (against the ~1-day 1b box)

**In the 1b box (overlay visual excellence):**
1. The error surface (U4/U5) — the single biggest trust gap; S-ERR pattern +
   copy.
2. Empty-cast first-run state (U12) — the first thirty seconds of a *new*
   user, currently a dead end.
3. Chip/panel visual refinement across the lab's stress set (forty,
   long-labels, dark, hostile) — typography, spacing, motion.
4. Clipboard-fallback surface (U10) — small, pairs with error work.

**Next (post-1b, overlay):** recents/pins (U7), scenario axis (U8), hotkey
pre-mount buffer (U20, eng), ARIA live regions (U19).

**Exploration (platform):** Coverage grid first — it's already on the roadmap
(the substrate exists: `performSwitch` + headless render), it has a motivating
bug story, and Page 4 of the canvas designs it for free while documenting
Backlot. Cast registry second. Everything else follows Coverage traction.

## 7. Assets & ground truth

- **Lab**: `pnpm dev:lab` → :3220. Toggles: cast size/shape, latency (hold
  `Rolling…`), failure (exercise S-ERR-02), env badge, host pages.
- **Screenshots**: `docs/img/*.png` (six Backlot captures, 2× scale). A
  scripted capture of every overlay state for Figma import is one ask away.
- **Tokens**: overlay palette in `packages/next/src/overlay/overlay.scss`
  (`--ink #f4f3ef`, `--bg #131312`, `--bg-raised #1b1b1a`, `--muted #8f8e88`,
  `--line #2e2d2b`, radius 10 / chip 999); Backlot app tokens in
  `examples/playground/src/styles/tokens.scss` (paper-and-ink + ok/warn/
  danger). The overlay is deliberately dark-on-anything; the host themes it
  only via `--alias-*`.
- **Brand vocabulary**: the two-column table in the root README is the copy
  contract (persona→Stand-in, switcher→Cast, scenario→Setup,
  deep link→Call sheet, coverage/continuity/dailies, Backlot, Slate).

## 8. Open questions to answer in Figma

1. How loud is persona-mode? Today: chip stripe + badge. Is that enough
   "you are not yourself" signal at a glance, or does the page deserve a
   perimeter cue (clap-stripe frame?) — and does that fight the "don't touch
   the host page" principle?
2. Error pattern: panel-inline vs chip-anchored toast (must work panel-closed)?
3. Does the scenario axis live in the row (per-persona Setup picker) or as a
   panel mode toggle?
4. Call sheet: is copy-URL enough, or does the panel preview TTL/route?
5. Coverage grid density: screenshots vs live iframes vs DOM-diff summaries?
6. What does the overlay look like at 40 personas — is search-first the
   answer (collapse groups by default past N)?
