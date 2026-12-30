> Archived design notes. The [current README](../../README.md) describes the released product.

# Backlot roles — RLS as the demo

Five roles (`owner · admin · producer · crew · client-viewer`) live on
`members.role`. The four **Roles at Meridian** personas share one scenario
(`meridian-full`) and one org — every difference you see between them is
row-level security answering the *same queries* differently per identity, not
seeded variation. Crew see only their own change requests; client-viewers see
only `client_visible` productions (and nothing else — approvals and the roster
aren't in their nav *or* their rows); invoices come back for owner/admin alone;
final approval is an owner-only UPDATE policy, the second owner-only danger
capability alongside org deletion.

Enforcement layering (deliberate): middleware checks auth presence only; RLS
policies (`examples/playground/supabase/migrations/20260712000000_roles_and_flows.sql`)
are the ground truth; `capabilities()` in `src/lib/roles.ts` derives which
chrome to render. A forged request past the chrome updates zero rows.

RLS gotcha worth stealing: permissive UPDATE policies OR together across
USING and WITH CHECK independently, so both sides of every transition policy
repeat the role predicate — otherwise a producer could pass review's USING and
approve's WITH CHECK in a single update.

![Producer's queue](img/approvals-producer.png)

![Client viewer's productions](img/projects-client-viewer.png)
