# Contributing

## Setup

```bash
pnpm install
pnpm dev        # builds packages, boots the Supabase stack, starts Backlot on :3210
pnpm dev:lab    # overlay lab on :3220 — no Docker needed
```

Read [FRICTION.md](./FRICTION.md) before touching stack setup, and
[HANDOFF.md](./HANDOFF.md) for current state. Ports are deliberately
non-default (3210/3220/553xx) — don't "fix" them.

## House rules

1. **A PR that changes behavior updates the relevant doc in the same PR.**
   Root README, `docs/` one-pagers, package READMEs, this file — whichever
   describes the thing you changed. Docs drift is the exact disease this
   product exists to fight; we don't get to have it.
2. **Every papercut gets a line in FRICTION.md** — date · what hurt ·
   severity. That file is the roadmap's input.
3. **No one logs out/in manually to view a role.** If you had to, add the
   missing persona instead of hand-mutating data.
4. **PRs that touch persona-visible UI carry call sheets** — a link per
   affected persona.
5. **Feature ideas mid-build go to [ROADMAP.md](./ROADMAP.md)** as one line,
   not into the diff.

## Invariants (do not "fix")

- Security gates: default-off, production hard-refusal (404 + DCE'd overlay),
  server-only service key (CI greps bundles), intent tokens, audit on every
  mint/exit, reserved fixture emails only.
- Dependency flow: `next`/`adapter-*` → `core` → `jose`. Nothing
  provider-specific enters core.
- The route folder stays `%5F_alias__` (App Router private-folder rule).
- `packages/next/src/overlay/overlay.css.ts` is generated — edit
  `overlay.scss`.
- The `"use client"` banner setup in `packages/next/tsup.config.ts` is
  load-bearing.
- Migrations carry explicit `GRANT`s.
- pnpm only; TS strict; new runtime deps get called out in the PR.

## Definition of done

CI green end-to-end. The e2e suite (`pnpm e2e`) is the executable spec — new
behavior grows a spec, and `00-warmup.spec.ts` must keep sorting first.
