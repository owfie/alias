> Archived design notes. The [current README](../../README.md) describes the released product.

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
(default bottom-right), monochrome palette, themeable only via
`--alias-*` custom properties on the host.

**The chip** (launcher): the alias mark (today a clapperboard slate) + label +
optional badge.
- Label: `Cast` (as yourself) → persona label (active) → `Rolling…`
  (in-flight).
- Active persona adds a clap-stripe edge and the env badge (`local` /
  `Backlot`).

**The panel** (command palette, ⌘⇧A): search combobox → grouped listbox
(rows: label + role chip + scenario tag) → footer (`Exit to self` — disabled
as yourself, `Copy call sheet` → `Copied ✓`, env badge, "switches are
logged"). Full keyboard model: arrows, Enter, Escape, focus trap, focus
returns to chip.

> **Copy retirement note (2026-07-12).** The labels above (`Cast`,
> `Rolling…`, `Copy call sheet`, "No stand-ins match.") are the film
> vocabulary that ships in `Overlay.tsx` today. That vocabulary is **retired
> for product UI** — it made the demo charming and the product confusing.
> Every Figma frame in §5 uses the plain copy defined there; the code rename
> lands with the 1b implementation pass. The film theme survives only inside
> the Backlot demo app, where it is the fictional company, not the product's
> voice.

> **Interaction-model note (2026-07-12).** Today's panel conflates **who**
> (persona) and **which state** (scenario) in one searchable list — rows
> carry scenario tags, and two personas exist purely to fake a second
> scenario. That's O(personas × scenarios) rows and doesn't survive a complex
> app. The 1b target is the **two-step picker** specified in §5: choose a
> persona, then (only when there's a choice to make) choose its state.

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
   The overlay *renders* the persona list; it never edits it. No CRUD in the overlay,
   ever — the platform may *visualize* config but the repo owns it.
3. **Trust is visible.** You always know who you are (chip), where you are
   (env badge), and that it's recorded ("switches are logged"). Exit to self
   is sacred and always one action away. Failure states must be as designed
   as success states — a tool that swaps auth sessions cannot fail silently.
4. **One vocabulary, plain and descriptive.** The words in code are the words
   on screen: *persona*, *scenario*, *preview link*, *Switching…*. No
   metaphors in product UI — a first-time user should never have to decode a
   term. (Film vocabulary is demo-only; see the copy retirement note in §1.)
   The vocabulary table in the root README is the contract.
5. **Keyboard-first, motion as material.** The palette pattern is the spine.
   Motion is how the overlay explains its state changes — the chip and panel
   are one continuous object that morphs, never two things that pop (§6).
   `prefers-reduced-motion` already disables the label-roll animation — keep
   parity for everything new.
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
| Persona browsing & search | ✦ (list, groups, roles) | ✦ registry view: full metadata, seed docs, config provenance |
| Scenario as a second axis | ✦ the state step: change scenario without changing identity | ✦ matrix view (identity × scenario) |
| Preview links | ✦ mint + copy for the current route + persona + scenario | ✦ manage: active links, TTLs, revocation, redemption log |
| Env awareness | ✦ badge | ✦ environment bindings (which staging/preview URLs) |
| Errors & diagnostics | ✦ inline, actionable, dev-facing | ✦ historical (which switches failed, when, why) |
| Audit | ✦ one-line hint only | ✦ the actual trail: every mint/exit, filterable |
| Coverage (route × personas) | link out only | ✦ core — the grid, the pro-plan-bug catcher |
| Visual regressions (per-persona diff) | — | ✦ per-build regression |
| Build digest | — | ✦ digest + notifications |
| Team, projects, tokens | — | ✦ |
| Onboarding / evaluation | ✦ empty state (no personas) teaches next step | ✦ sandbox demo on the mock adapter — try alias before installing |
| PR integration | — | ✦ preview links in PR template → rendered checks |

**Explicitly not, either surface** (aligned with ROADMAP): persona editing UI
(config-as-code), any prod override, MCP (deferred), a hosted auth provider.
The platform never holds your service keys — Coverage and visual regressions
consume CI artifacts (screenshots captured where the keys already live), not
live credentials.

**Platform posture note:** the overlay + packages stay the free OSS wedge;
the platform is the team surface (shared preview links, Coverage, audit,
build digests). Design the seam so the overlay is *complete without the platform* —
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
- U6 ✅ [O] I can find one persona among 40 by typing any part of its label,
  role, or group. (Scenario search moves to the state step — see §5; today it
  still matches in the flat list.)
- U7 🎨 [O] I can re-become one of my last few personas without searching
  (recents/pinned — worth exploring, cheap to cut).
- U8 🎨 [O] I can change the *state* (seeded scenario) without changing who I
  am. Today two personas fake this axis by existing twice; the two-step
  picker (§5) makes state a first-class second step instead.
- U21 🎨 [O] When my *real* session already matches a defined persona (anon,
  admin…), the overlay tells me — I shouldn't need to switch to become
  something I already am. (§5 detection; adapter `match` predicate, eng
  post-design.)
- U22 🔭 [O→P] When I hit a session or state that matches *no* persona, I can
  backpropagate it into `alias.config.ts` — via a generated persona snippet
  or a copy-paste prompt for an agent. The config↔runtime loop becomes
  bidirectional without the overlay ever writing files. (§5 backpropagation.)

**Preview links & sharing**
- U9 ✅ [O] I can copy a preview link for exactly what I'm looking at
  (route + persona + scenario) and paste it into a PR.
- U10 🎨 [O] When the clipboard is blocked, I still get the URL visibly.
- U11 🔭 [P] As a reviewer, I open a preview link and *am* that persona on
  that route with zero setup; as a lead I can see and revoke live links.

**Onboarding & trust**
- U12 🎨 [O] On a fresh install with zero personas, the panel teaches the
  next step (a definePersona snippet pointer), not "No stand-ins match."
- U13 ✅ [O] I can see that switches are audited (footer hint); 🔭 [P] as a
  lead I can browse the audit trail (who minted what, where, when).
- U14 🔭 [P] As an evaluating dev, I can play with a live sandbox (mock
  adapter) before installing anything.

**Cross-persona insight (the platform's reason to exist)**
- U15 🔭 [P] As a PM/designer/QA, I see one route rendered as every persona
  side-by-side (Coverage) and spot the persona whose view is broken — the
  pro-plan billing bug (FRICTION 2026-07-06) is the motivating exhibit.
- U16 🔭 [P] As a team, each build tells us which personas' views changed
  (build digest) and flags visual regressions per persona.
- U17 🔭 [P] As a new hire, the persona registry documents every product
  state that matters, with the seed that produces it.
- U18 🔭 [O→P] From the overlay, "Open in Coverage" takes the current route
  into the grid; from the platform, every cell deep-links back via preview
  link.

**Accessibility & resilience (cross-cutting)**
- U19 ✅ [O] Full keyboard operation; ✅ reduced-motion parity; 🎨 audit the
  ARIA story for the new states (error/live regions for `Switching…`/failure,
  step announcements in the two-step picker).
- U20 🎨 [O] The hotkey works from first paint (pre-mount buffer — an eng
  fix, but design should assume it).

## 5. The canvas map — Figma file structure

One Figma file, five pages. Frames named `S-<AREA>-<NN> <name>` so lab
screenshots, e2e assertions, and design frames share a vocabulary.

### Product copy (the 1b contract — plain, descriptive)

Every frame uses this copy. Left = where it appears, right = the string.

| Where | Copy |
|---|---|
| Chip, as yourself | `You` (+ the alias mark) |
| Chip, active | persona label (+ stripe + env badge) |
| Chip, in-flight | `Switching…` |
| Panel input, persona step | `Search personas…` |
| Panel input, state step | `Search states…` (persona shown as a token in the input) |
| State step, first row | `Default state` (the persona as configured) |
| Footer, return action | `Back to yourself` (disabled as yourself) |
| Footer, share action | `Copy preview link` → `Link copied ✓` |
| Footer, audit hint | `Switches are logged` |
| Search miss, persona step | `No personas match "<q>"` |
| Search miss, state step | `No states match "<q>"` |
| Empty (no personas defined) | `No personas yet` + `Define one in alias.config.ts →` (docs link) |
| Env badge | the real environment name: `local`, `preview`, … |
| Detected match (panel, as yourself) | `Your session matches <persona>` + `you` marker on that row |
| Undocumented session (panel, as yourself) | `This session isn't in your personas` + `Copy persona snippet` / `Copy agent prompt` |

Retired copy → replacement, for grepping lab screenshots and e2e strings:
`Cast`→`You`, `Rolling…`→`Switching…`, `Copy call sheet`→`Copy preview
link`, `Copied ✓`→`Link copied ✓`, `Exit to self`→`Back to yourself`,
`No stand-ins match.`→`No personas match "<q>"`.

### The two-step picker (personas ≠ states)

Today one flat list conflates **who** and **which state**, which is
O(personas × scenarios) rows. The panel becomes a two-step command palette:

1. **Persona step** — grouped list of personas only (label + role chip; no
   scenario tags in rows). A persona with multiple applicable states shows a
   trailing count (`2 states ›`).
2. **State step** — opt-in, never blocking: the persona's applicable states,
   `Default state` first. The chosen persona collapses into a **token** in
   the search input.

**Naming rule (2026-07-12): a persona label names a user type, nothing
else.** `Trial user`, `Pro`, `Founder`, `Client viewer` — not
`Trial user · day 13 · no card`. State descriptors (`Day 13 · no card`,
`Expired card`, `Year one`) live only in the state step. Litmus test: a `·`
in a persona label is smuggling state. This is what makes "toggle user type
from any screen, agnostic of state" possible — the persona step stays a
short list of clean nouns no matter how many states the app accumulates.

Config-schema implication (ships with the 1b implementation):
`definePersona` grows a `states: [{ id, label, scenario }]` axis
(single-scenario shorthand `scenario:` stays). In the playground this
collapses today's label-encoded pairs: the three "Billing states" personas
become `Trial user` (Day 13 · no card) and `Pro` (Expired card / All seats
filled); `Founder · day zero` + `Founder · year one` become one `Founder`
with two states.

Keyboard model:
- **Enter on a persona always switches immediately** — default state (or the
  persona's current state, if you're re-selecting it). The fast path is two
  keystrokes (⌘⇧A, type, Enter) for *every* persona, regardless of how many
  states it has. State is never a toll gate.
- → (or clicking the `n states ›` count) on a persona with several states →
  state step; Enter there switches with that state.
- Backspace on an empty query removes the token → back to the persona step.
  Esc pops one step; Esc at the persona step closes the panel.
- Search is step-scoped: persona step matches label/role/group; state step
  matches state names only.
- While active as a persona, the panel opens with a `Change state` action
  that jumps straight to the state step for the current persona (U8).

### Session detection & backpropagation (the config ↔ runtime loop)

alias exists to kill the pile of throwaway test logins. Two consequences,
both new 2026-07-12:

- **Detection (U21, design in 1b):** if the *real* current session already
  matches a defined persona (e.g. you're signed in as an admin, or you're
  anonymous and an `Anonymous` persona exists), the panel says so — a quiet
  `Your session matches <persona>` line above the list, and the matched row
  carries a `you` marker. The chip stays `You` (you haven't switched;
  nothing is borrowed). Matching is adapter work: a per-persona `match`
  predicate over the live session (role/claims/org), eng ships post-design.
- **Backpropagation (U22, exploration):** when the session or an encountered
  state matches *no* persona, that's undocumented surface area. The panel
  offers `This session isn't in your personas` with `Copy persona snippet`
  (a generated `definePersona` block from the observed identity) and
  `Copy agent prompt` (observed role/claims/org/route packaged as a prompt
  for an agent to add persona + seed). **The overlay never writes files** —
  principle 2 stands; copy-to-paste is the overlay ceiling. Fully automatic
  backprop (a codemod, `alias sync`) is a CLI/platform concern.

### Page 1 · `Overlay / States` (the matrix — 1b core)

**Chip row** (one frame per state, both light & dark host):
- `S-CHIP-01 hidden` (disabled/misconfigured — today: nothing; explore a
  dev-only ghost?)
- `S-CHIP-02 self` (`You`)
- `S-CHIP-03 active` (persona label + stripe + badge)
- `S-CHIP-04 switching`
- `S-CHIP-05 error` 🎨 new — post-failure chip (transient shake? persistent
  warn tint until acknowledged?)
- `S-CHIP-06 long-label` (truncation behavior, from the lab's long set)

**Panel — persona step** (rows × content variants):
- `S-PANEL-01 personas-12-grouped` · `S-PANEL-02 flat` · `S-PANEL-03 forty`
  (scroll) · `S-PANEL-04 long-labels` · `S-PANEL-05 search-miss` ·
  `S-PANEL-06 empty` 🎨 (U12 first-run teaching state) ·
  `S-PANEL-07 switching` · `S-PANEL-08 link-copied` ·
  `S-PANEL-09 clipboard-fallback` 🎨 (U10) ·
  `S-PANEL-10 as-persona` (`Back to yourself` enabled, current row marked,
  `Change state` action visible)

**Panel — state step** 🎨 new (U8, the second axis):
- `S-PANEL-11 state-step` (persona token in input, `Default state` +
  states listed)
- `S-PANEL-12 state-step-search-miss`
- `S-PANEL-13 change-state` (entered from active persona via `Change state`)

**Panel — session awareness** 🎨 new (U21/U22):
- `S-PANEL-14 detected-match` (as yourself; `Your session matches Owner`
  line, matched row marked `you`)
- `S-PANEL-15 undocumented-session` (as yourself; no persona matches — the
  backprop affordance: snippet / agent-prompt copy actions)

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
- `F-01 switch` (fast path) chip → panel → persona Enter → switching →
  reload-as-persona
- `F-02 exit` (incl. disabled state as self)
- `F-03 preview-link` mint → copied → paste-in-PR → **redeem in fresh
  browser** (the wow moment — storyboard it end to end)
- `F-04 failure` switch → error surface → retry → success (design the loop,
  not just the state)
- `F-05 first-run` install → empty panel → first persona → first switch
- `F-06 state-swap` 🎨 (U8: active persona → `Change state` → state step →
  switching — identity unchanged)
- `F-07 two-step switch` 🎨 persona with several states: persona step →
  token morph → state step → Enter (the morph is the motion showcase, §6)

### Page 3 · `Overlay / Contexts & theming`
- Corners (4), light/dark/hostile hosts (lab routes), env badge variants
  (`local` / `preview`), `--alias-*` host-theming demo (one branded host),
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
- `IA-01` sitemap: Project → **Coverage · Personas · Preview links ·
  Digest · Regressions · Audit · Settings**
- Wireframes: `P-01 Coverage grid` (route picker × persona columns; cell =
  screenshot + diff badge; click-through = preview link), `P-02 Persona
  registry` (persona card: identity, scenario, seed source link, "where
  used"), `P-03 Preview links` (active links, TTL countdown, revoke,
  redemption log), `P-04 Audit trail`, `P-05 Build digest` (email/Slack
  card), `P-06 sandbox onboarding` (mock-adapter demo before install).
- Constraint to honor in every wireframe: the platform consumes **artifacts
  and tokens**, never your service keys.

## 6. Motion — the chip and panel are one object

**Reference:** the Agentation dev toolbar (screenshot in the Figma file,
node `1-11`) — a compact dark pill that *morphs* fluidly between collapsed
and expanded states. Nothing pops in or out; every state change reads as the
same physical object changing shape. That's the target feel.

**The one rule:** chip ↔ panel ↔ state step are a single continuous surface.
Transitions are container morphs (position, size, radius interpolate) with
content cross-fading inside — never unmount/mount.

**Transition table** (spring values are react-spring/Framer Motion
`{ stiffness, damping }`; durations are perceived, for the Figma prototype
settings):

| Transition | Treatment | Spring / duration |
|---|---|---|
| Chip → panel (open) | Container morph anchored to the corner: radius 999 → 12, width/height spring up; chip content fades out −8 px, panel content fades in +8 px staggered ~30 ms | `soft` 380/32, ~240 ms |
| Panel → chip (close) | Reverse morph, content fades first, container follows | `soft`, ~200 ms |
| Persona step → state step | Chosen row morphs into the input token (FLIP); list slides −16 px out / +16 px in with fade | `fast` 500/36, ~180 ms |
| State step → persona step (Backspace/Esc) | Token expands back into its row; lists slide the opposite way | `fast`, ~180 ms |
| Chip label change (`You` → persona → `Switching…`) | Vertical text roll: old line up, new line down, mask-clipped | ~160 ms ease-out |
| `Switching…` in-flight | Subtle edge shimmer on the chip; no spinner | loop, 1.2 s |
| `Copy preview link` → `Link copied ✓` | Label cross-fade + check draw-in | ~120 ms |
| Failure | Chip shake (3 × 4 px horizontal) + warn tint fades in; error banner slides down from the input inside the panel | shake 240 ms; tint `soft` |
| List height changes (search filtering) | Panel height springs; rows FLIP, never reflow instantly | `fast` |

**Tokens:** define exactly two springs — `--alias-motion-soft` (380/32) and
`--alias-motion-fast` (500/36) — in `overlay.scss` next to the palette, and
mirror them as the only two Smart Animate settings in Figma ("gentle
spring"), so design and code stay in lockstep. Max one overshoot; this is an
instrument, not a toy.

**Reduced motion:** every transform above degrades to an 80 ms opacity fade;
text rolls become plain swaps; the shimmer becomes a static state. (Parity
already exists for the current roll animation — keep it total.)

## 7. Opportunities ranked (against the ~1-day 1b box)

**In the 1b box (overlay visual excellence):**
1. The error surface (U4/U5) — the single biggest trust gap; S-ERR pattern +
   copy.
2. The two-step picker + de-filmed copy (§5) — the interaction model and the
   words, designed together; everything else renders inside this frame.
   Includes the naming rule (clean user-type labels; state descriptors only
   in the state step) and the session-awareness rows (S-PANEL-14/15) — the
   detection/backprop *surfaces* are cheap to design now even though the
   adapter `match` predicate and snippet generation are post-1b eng.
3. Empty first-run state (U12) — the first thirty seconds of a *new* user,
   currently a dead end.
4. Chip/panel visual refinement across the lab's stress set (forty,
   long-labels, dark, hostile) — typography, spacing, and the §6 motion
   system.
5. Clipboard-fallback surface (U10) — small, pairs with error work.

**Next (post-1b, overlay):** recents/pins (U7), hotkey pre-mount buffer
(U20, eng), ARIA live regions (U19), the code-side copy rename shipping the
§5 table.

**Exploration (platform):** Coverage grid first — it's already on the roadmap
(the substrate exists: `performSwitch` + headless render), it has a motivating
bug story, and Page 4 of the canvas designs it for free while documenting
Backlot. Persona registry second. Everything else follows Coverage traction.

## 8. Assets & ground truth

- **Lab**: `pnpm dev:lab` → :3220. Toggles: persona-set size/shape, latency
  (hold the in-flight state), failure (exercise S-ERR-02), env badge, host
  pages.
- **Screenshots**: `docs/img/*.png` (six Backlot captures, 2× scale). A
  scripted capture of every overlay state for Figma import is one ask away.
- **Tokens**: overlay palette in `packages/next/src/overlay/overlay.scss`
  (`--ink #f4f3ef`, `--bg #131312`, `--bg-raised #1b1b1a`, `--muted #8f8e88`,
  `--line #2e2d2b`, radius 10 / chip 999); Backlot app tokens in
  `examples/playground/src/styles/tokens.scss` (paper-and-ink + ok/warn/
  danger). The overlay is deliberately dark-on-anything; the host themes it
  only via `--alias-*`. Motion tokens: §6.
- **Vocabulary**: the table in the root README is the copy contract — one
  plain vocabulary (persona, scenario, preview link); film terms are
  demo-only. The §5 copy table is its overlay-level expansion.

## 9. Open questions to answer in Figma

1. How loud is persona-mode? Today: chip stripe + badge. Is that enough
   "you are not yourself" signal at a glance, or does the page deserve a
   perimeter cue (a framed border?) — and does that fight the "don't touch
   the host page" principle?
2. Error pattern: panel-inline vs chip-anchored toast (must work panel-closed)?
3. ~~Does the scenario axis live in the row or as a panel mode toggle?~~
   **Resolved 2026-07-12: it's a second step** (§5). Remaining sub-question:
   does the persona row's state count (`2 states ›`) read clearly, or does
   the row need to preview the default state's name?
4. Preview link: is copy-URL enough, or does the panel preview TTL/route?
5. Coverage grid density: screenshots vs live iframes vs DOM-diff summaries?
6. At 40 personas the persona step stays flat-searchable (states no longer
   multiply rows) — but should groups collapse by default past N? And does
   the state step ever need groups of its own?
7. Detection (U21): does the match hint belong on the chip too (`You`
   + a subtle `= Owner` tag), or is panel-only quieter and enough? And does a
   detected match reorder the list (matched row first)?
8. State stickiness: switching persona is state-agnostic — but if I'm in
   `Expired card` as Pro and switch to Owner, do I land on Owner's
   `Default state` or the nearest equivalent state? (Current spec: default;
   sticky only when re-selecting the same persona.)
