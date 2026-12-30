> Archived design notes. The [current README](../../README.md) describes the released product.

# Onboarding wizard

A 4-step org setup (studio profile → first production → invites → review)
whose progress is a server-side row (`org_onboarding.current_step` +
collected fields), written through RLS as the user. The `(app)` layout routes
owners/admins with an unfinished row back into `/onboarding` — so reloading,
navigating away, or switching devices resumes exactly where the org left off.

The point for alias: **mid-flow states are personas.** `new-owner-step-2`
drops you into step 2 with step 1 already captured — a state that's normally
minutes of manual clicking away (and that nobody re-tests after wizard
changes). Finishing the wizard stages the named first production as a real
project row.

![Step 2, resumed from the server](img/wizard-step-2.png)
