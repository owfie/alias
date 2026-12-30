> Archived design notes. The [current README](../../README.md) describes the released product.

# Approval chain

Crew submit a budget/schedule change request → a producer marks it reviewed →
the owner approves or rejects. State lives in `change_requests.status`
(`submitted → reviewed → approved|rejected`) and the transitions are enforced
by paired USING/WITH CHECK RLS policies, not by application code — the server
actions in `src/app/(app)/approvals/actions.ts` run as the *user* and simply
surface "transition refused by row-level security" when a role tries to skip
a step.

Personas capture each stage of the chain: `meridian-crew` (submitter awaiting
review), `meridian-producer` (queue with a submitted item to review),
`enterprise-admin` (owner with a reviewed item awaiting sign-off plus decided
history). Because every switch re-seeds `meridian-full` idempotently, the
chain is always in the same demonstrable position — the e2e spec walks a
transition at both stages deterministically.

![Owner sign-off](img/approval-detail-owner.png)
