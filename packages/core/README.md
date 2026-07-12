# @alias-is/core

The provider-neutral pipeline behind [alias](https://github.com/owfie/alias):
persona types, the switch/exit/enter state machine, environment guards, intent
and call-sheet tokens, the encrypted return cookie, and the audit trail. Its
only runtime dependency is `jose`.

You almost certainly want a framework binding plus an adapter instead of this
package directly:

```bash
pnpm add @alias-is/next @alias-is/adapter-supabase   # or @alias-is/adapter-mock
```

Core is what those packages agree on. The load-bearing contract is the
adapter interface — all providers reduce to "produce cookies the provider's
own middleware accepts":

```ts
interface AuthAdapter {
  ensureIdentity(persona, ctx): Promise<Identity>       // idempotent, self-healing
  mintSession(identity, persona, ctx): Promise<SessionArtifacts>  // REAL session
  captureSession(req): SessionArtifacts | null          // for exit-to-self
  clearSession(): SessionArtifacts
  identifyActor?(req): string | null                    // audit metadata
}
```

Security gates live here and are not configurable away: nothing activates
unless `ALIAS_ENABLED === 'true'`; production is refused unconditionally
(resolved from `VERCEL_ENV`/`NODE_ENV`, no override exists); mutating ops
require a short-lived signed intent token and same-origin; the return cookie
is httpOnly and JWE-encrypted; personas must use a reserved email domain; and
every mint/exit emits an audit record.

Full model and vocabulary: the
[root README](https://github.com/owfie/alias#readme).
