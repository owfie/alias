# Overlay lab (`examples/overlay-lab`)

An isolated environment for iterating on the switcher overlay: a minimal Next
app on **port 3220** running entirely on the [mock adapter](./adapter-mock.md)
— no Docker, no Supabase, boots in seconds.

```bash
pnpm dev:lab   # from the repo root
```

The control strip (bottom-left, host chrome, outside the shadow root) drives
everything the overlay can be in:

- **cast** — 3 / 12-grouped / 12-flat / 40 personas / contractually-oversized
  labels. The overlay gets all data from `GET /api/__alias__/state`, so the
  toggles are cookies the route handler reads to pick which pre-built handler
  serves the request (`src/app/api/%5F_alias__/[...op]/route.ts`).
- **latency** — adapter-injected delay; hold the "Switching…" in-flight state.
- **switch fails** — adapter throws on mint; exercise error handling. The
  overlay surfaces this as a chip-anchored toast (panel closed) or an inline
  banner under the search input (panel open), each with Retry/dismiss, plus a
  warn-tinted chip until acknowledged.
- **env** — local vs Backlot badge. The handler resolves env per request from
  `process.env`, so the lab overrides `ALIAS_ENV` around the delegated call.
  Lab-only hack; never copy it.
- **pages** — light, dark, and a hostile host (`* { !important }` resets,
  Comic Sans, revert rules, a transformed max-z-index stacking trap) that must
  never touch the overlay. The e2e suite asserts the same invariant against
  the playground.

Fast SCSS loop: `pnpm dev:lab` also runs `build-css.mjs --watch`, and the lab
webpack-aliases `@alias-is/next` to its **source** (`transpilePackages` +
`extensionAlias`), so saving `packages/next/src/overlay/overlay.scss`
hot-reloads the overlay without a tsup rebuild. CI builds the lab
(`pnpm --filter overlay-lab build`) to keep that alias honest.

The lab doubles as an architecture proof: the entire pipeline running on a
mock adapter is what "nothing provider-specific in core" looks like at runtime.
