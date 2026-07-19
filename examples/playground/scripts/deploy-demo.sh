#!/usr/bin/env bash
# Deploy the playground to the shared demo (demo.alias.is).
#
# Why this is a script: the flow has four non-obvious constraints, each
# discovered the hard way on 2026-07-18/19 —
#  1. `vercel pull` writes literal "[SENSITIVE]" placeholders (CLI 56 marks
#     env vars sensitive); a build with those inlines the string into
#     NEXT_PUBLIC_* consumers and breaks middleware + tree-shakes the overlay.
#  2. Deploys MUST be --target=preview: alias is inert in production by
#     design, and the env vars are preview-scoped.
#  3. The pnpm monorepo's traced file paths are repo-root-relative, so the
#     prebuilt output deploys from the REPO ROOT, not this directory.
#  4. vercel.json "regions" does not survive into prebuilt output; function
#     regions are patched into each .vc-config.json (syd1 = colocated with
#     the Supabase project; without this, functions land in iad1 and every
#     DB round trip crosses the Pacific).
set -euo pipefail

PLAYGROUND="$(cd "$(dirname "$0")/.." && pwd)"
ROOT="$(cd "$PLAYGROUND/../.." && pwd)"
ENV_FILE="$PLAYGROUND/.vercel/.env.preview.local"
DEMO_URL="https://demo.alias.is"

# 1. Guard: build-time env must hold real values, not pull placeholders.
if [ ! -f "$ENV_FILE" ]; then
  echo "✗ $ENV_FILE missing — run 'vercel pull --environment=preview' then restore real NEXT_PUBLIC_* values." >&2
  exit 1
fi
if grep -E '^(NEXT_PUBLIC_[A-Z_]+)="\[SENSITIVE\]"' "$ENV_FILE" >/dev/null; then
  echo "✗ $ENV_FILE has [SENSITIVE] placeholders in NEXT_PUBLIC_* vars — restore real values before building." >&2
  exit 1
fi

# 2. Build.
cd "$PLAYGROUND"
vercel build

# 3. Pin node functions to syd1.
node -e '
const fs = require("node:fs"), path = require("node:path");
let patched = 0;
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name === ".vc-config.json") {
      const cfg = JSON.parse(fs.readFileSync(p, "utf8"));
      if ((cfg.runtime ?? "").startsWith("nodejs")) {
        cfg.regions = ["syd1"];
        fs.writeFileSync(p, JSON.stringify(cfg));
        patched++;
      }
    }
  }
}
walk(".vercel/output/functions");
console.log(`pinned ${patched} functions to syd1`);
'

# 4. Deploy from the repo root (path-trace constraint), preview target.
rm -rf "$ROOT/.vercel/output"
cp -R "$PLAYGROUND/.vercel/output" "$ROOT/.vercel/output"
cd "$ROOT"
URL=$(vercel deploy --prebuilt --target=preview 2>&1 | grep -o 'https://backlot-demo-[a-z0-9]*-owfies-projects\.vercel\.app' | tail -1)
[ -n "$URL" ] || { echo "✗ deploy failed — no deployment URL in output" >&2; exit 1; }
echo "deployed: $URL"

# 5. Re-point both stable aliases.
vercel alias set "$URL" demo.alias.is
vercel alias set "$URL" backlot-demo-preview.vercel.app

# 6. Pre-warm each route's function so the first human visit isn't a cold
#    start. Authed routes 307 at the middleware BEFORE their function runs,
#    so warm them with a real session: mint one from GoTrue and hand-roll
#    the @supabase/ssr cookie (base64url of the token-grant response).
ANON=$(grep '^NEXT_PUBLIC_SUPABASE_ANON_KEY=' "$ENV_FILE" | cut -d'"' -f2)
SUPA=$(grep '^NEXT_PUBLIC_SUPABASE_URL=' "$ENV_FILE" | cut -d'"' -f2)
REF=$(printf '%s' "$SUPA" | sed -E 's#https://([^.]+).*#\1#')
SESSION=$(curl -s -X POST "$SUPA/auth/v1/token?grant_type=password" \
  -H "apikey: $ANON" -H "content-type: application/json" \
  -d '{"email":"dev@polynomial.local","password":"polynomial-dev"}')
COOKIE="sb-$REF-auth-token=base64-$(printf '%s' "$SESSION" | base64 | tr -d '\n' | tr '+/' '-_' | tr -d '=')"
# /login warms cookieless (authed requests 307 off it at the middleware).
echo "warm /login → $(curl -s -o /dev/null -w '%{http_code}' "$DEMO_URL/login")"
for path in /api/__alias__/state /board /projects /members /insights /settings/billing /settings/invoices; do
  code=$(curl -s -o /dev/null -w '%{http_code}' -H "Cookie: $COOKIE" "$DEMO_URL$path")
  echo "warm $path → $code"
done

echo "✓ demo live at $DEMO_URL"
