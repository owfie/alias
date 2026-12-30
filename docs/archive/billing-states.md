> Archived design notes. The [current README](../../README.md) describes the released product.

# Billing states

Billing depth is a matrix of plan × role × payment state, and each cell is one
switch away:

- `trial-day-13` — day 13 of 14, no card, upgrade pressure; also the **plan
  gate**: `/approvals` renders an upsell because `planHasApprovals('trial')`
  is false (feature gating lives in `src/lib/roles.ts`).
- `expired-card` — pro plan in dunning, with an invoice history whose latest
  row is `failed`.
- `seats-full` — pro plan at its seat ceiling: the meter is full and the
  invite form is replaced by a blocked banner.
- `enterprise-admin` — enterprise seats, paid invoice history, owner-only
  danger zone.
- Invoices are per-ROLE on the same plan too: `invoices_select` is owner/admin
  only, so a producer in the same org gets zero rows from the same query.

The founders pair (`founders-day-0` / `founders-year-1`) shares one email and
one org across two scenarios — proof that the data scenario is an axis
independent of identity.

![Dunning](img/billing-dunning.png)

![Seat ceiling](img/team-seats-full.png)
