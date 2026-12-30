# Releasing Alias

Use Node 22+ and the pnpm version pinned in the root manifest. The four
`@alias-is/*` packages ship together. For subsequent releases, update all
four versions before packing. Each consumer will depend on the exact
published core version.

## Check the artifacts

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm test
pnpm check:pack
```

The pack check uses `pnpm pack` and `tar` to assemble a temporary consumer.
It imports the four packages and the Next.js client entry from their
tarballs, checks package contents and tests the disabled handler. External
dependencies come from the workspace install, so this step works offline.

## Publish to npm

Use a clean, up-to-date `main` checkout with passing CI, including the
Supabase, browser and production checks. Verify that the npm account has
publish access to the `@alias-is` scope.

```sh
npm whoami
pnpm --filter '@alias-is/*' -r publish --publish-branch main --dry-run
```

Review the four names, versions and file lists. When ready to publish
publicly, repeat the last command without `--dry-run`. Check each published
version with `npm view @alias-is/core version` and the corresponding adapter
and Next.js package names. Try the documented install in a fresh app.

## GitHub release files

To distribute without a registry, build and verify the packages, then run

```sh
mkdir -p dist/release
pnpm --filter '@alias-is/*' -r pack --pack-destination "$PWD/dist/release"
```

Attach the four matching tarballs to the GitHub release. Update the version and URLs in the README, and verify installation in a clean project with core and the other packages in the same npm command.
