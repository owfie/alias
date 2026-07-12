# ROADMAP

Four buckets. Feature ideas that surface mid-build get one line here instead
of becoming scope. FRICTION.md feeds this file; this file feeds nothing
automatically — items move by deliberate choice.

## Now (this sprint — polish & depth)

- Overlay polish pass (1b): visual excellence via the
  [overlay lab](docs/overlay-lab.md); design the missing error state
  (FRICTION 2026-07-12).
- Backlot depth: 5 roles enforced by RLS, onboarding wizard with server-side
  progress, crew→producer→owner approval chain, billing depth (seats, invoice
  history, plan gating), empty-vs-rich scenario pairs. Every state = a persona.
- Docs discipline: per-package READMEs, docs/ one-pagers, this file,
  CONTRIBUTING.

## Next

- **Claim the npm org** `alias-is` (logged-in npmjs.com check; registry showed
  no packages/user 2026-07-11) and dry-run the publish pipeline
  (changesets or `pnpm publish -r --dry-run`; `files`/exports already set).
- **Supabase CLI 2.x locally** — should delete the Kong-restart hack in
  `examples/playground/scripts/db-reset.mjs`. Coordinate: the "form" project
  on this machine shares the brew CLI.
- **`doctor` preflight** — the biggest FRICTION cluster: Docker up, ports
  free, `.env.local` present, stack healthy, dev login works; wire into
  `pnpm dev` failure paths.
- **Pin `supabase/setup-cli` version in CI** (currently `latest` — a
  future-flake source).

## Later

- **Auth.js adapter** (`@alias-is/adapter-authjs`) — validates
  `ensureIdentity → mintSession` on a second real provider; self-signed
  session encode + cookie chunking. Then Clerk.
- **Coverage view** — one route × N personas side-by-side; the pro-plan
  billing bug (FRICTION 2026-07-06) is the motivating exhibit.
- **Continuity** (visual regression per persona) and **Dailies** (per-build
  diff digest).
- `create-alias-route` codemod / louder docs for the `%5F_alias__` folder trap.
- Lint for grant-less `create table` in migrations.
- Always-mounted hotkey listener so ⌘⇧A works before the lazy chunk mounts.
- Multi-org `getOrgContext` in Backlot (one-org assumption stands today).
- Repo visibility flip: `gh repo edit owfie/alias --visibility public`.

## Explicitly not

- A second app archetype (B2C storefront etc.) — one deep demo beats two
  shallow ones.
- An MCP surface.
- Any production override for the environment gates. No exceptions; not a
  backlog item.
- Component-boundary mocking (Storybook's job, not ours).
