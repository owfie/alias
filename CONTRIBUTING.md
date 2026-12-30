# Contributing

Use Node.js 22+ and the pnpm version pinned in the root manifest. Run `pnpm install` and `pnpm build` first.

| Command | Purpose |
| --- | --- |
| `pnpm dev:demo` | Plain Node billing example on 3230 |
| `pnpm dev:site` | Static landing page on 3240 |
| `pnpm dev:lab` | [Next.js overlay lab](docs/overlay-lab.md) on 3220 |
| `pnpm dev` | Polynomial on 3210 with local Supabase on 553xx. Requires Docker and Supabase CLI 2.109.1. |
| `pnpm typecheck` and `pnpm test` | Type and package checks |
| `pnpm check:pack` | Verify package tarballs and imports after a build |
| `pnpm test:examples` | Landing page and vanilla browser tests |
| `pnpm e2e` | Reset the **local playground database** and run the serial Next.js suite |
| `pnpm check:prod-gate` | Build and verify the disabled overlay and production 404 on port 3105 |

Install Chromium once with `pnpm --filter alias-e2e exec playwright install chromium`. For an existing compatible browser, set `CHROMIUM_PATH`. With the local Supabase stack running, use `pnpm --filter @alias-is/adapter-supabase test:integration` to verify provider sessions.

Update the relevant documentation and tests alongside behavior changes. Give reviewers the route, persona and state to try. Keep signed preview links, real user data and secrets out of public issues, logs and pull requests.

Keep provider-specific logic in adapters. The handler owns environment checks, intent tokens, session restoration and audit records. The app owns memberships and repeatable fixture seeds. Include explicit grants with new demo migrations. Edit `overlay.scss`, as the build generates `overlay.css.ts`.

See [release checks](docs/releasing.md) and [v0 scope](ROADMAP.md). The site uses a local copy of Atto UI’s CSS tokens, its control sizing and the accompanying Inter fonts. The static picker simulates roles in the browser and never exposes a live session endpoint.
