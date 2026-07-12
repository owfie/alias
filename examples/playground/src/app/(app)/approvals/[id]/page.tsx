import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import { castName } from '@/lib/cast'
import { money, type ChangeRequest } from '@/lib/approvals'
import { approveRequest, rejectAtApproval, rejectAtReview, reviewRequest } from '../actions'
import styles from '../approvals.module.scss'

export default async function ApprovalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')
  if (!ctx.can.seeApprovals) redirect('/approvals')

  const { id } = await params
  const supabase = await createClient()
  // RLS scope: a crew member can open their own request, a producer anyone's,
  // a client-viewer nothing — same query for everyone.
  const { data: r } = await supabase
    .from('change_requests')
    .select('*')
    .eq('id', id)
    .maybeSingle<ChangeRequest>()
  if (!r) notFound()

  const canReview = ctx.can.review && r.status === 'submitted'
  const canApprove = ctx.can.approve && r.status === 'reviewed'

  return (
    <section>
      <p className={styles.crumb}>
        <Link href="/approvals">← Approvals</Link>
      </p>
      <header className={styles.head}>
        <h1>{r.title}</h1>
        <p className={styles.sub}>
          <span className={styles.kind} data-kind={r.kind}>
            {r.kind}
          </span>{' '}
          {money(r.amount_cents)} · submitted by {castName(r.submitted_by, ctx.userId)}
        </p>
      </header>

      {r.body ? <p className={styles.body}>{r.body}</p> : null}

      <ol className={styles.chain} data-testid="approval-chain">
        <li data-state="done">
          <strong>Submitted</strong> by {castName(r.submitted_by, ctx.userId)}
        </li>
        <li data-state={r.reviewed_by ? 'done' : r.status === 'submitted' ? 'current' : 'todo'}>
          <strong>Producer review</strong>
          {r.reviewed_by ? <> by {castName(r.reviewed_by, ctx.userId)}</> : ' — pending'}
        </li>
        <li
          data-state={
            r.status === 'approved' || (r.status === 'rejected' && r.approved_by)
              ? 'done'
              : r.status === 'reviewed'
                ? 'current'
                : 'todo'
          }
        >
          <strong>Owner sign-off</strong>
          {r.approved_by ? <> by {castName(r.approved_by, ctx.userId)}</> : ' — pending'}
        </li>
      </ol>

      <p className={styles.statusLine}>
        Status:{' '}
        <span className={styles.status} data-status={r.status} data-testid="approval-detail-status">
          {r.status}
        </span>
      </p>

      {canReview || canApprove ? (
        <div className={styles.actionsBar}>
          {canReview ? (
            <>
              <form action={reviewRequest}>
                <input type="hidden" name="id" value={r.id} />
                <button type="submit" className={styles.primary} data-testid="review-cta">
                  Mark reviewed
                </button>
              </form>
              <form action={rejectAtReview}>
                <input type="hidden" name="id" value={r.id} />
                <button type="submit" className={styles.ghost} data-testid="reject-cta">
                  Reject
                </button>
              </form>
            </>
          ) : null}
          {canApprove ? (
            <>
              <form action={approveRequest}>
                <input type="hidden" name="id" value={r.id} />
                <button type="submit" className={styles.primary} data-testid="approve-cta">
                  Approve
                </button>
              </form>
              <form action={rejectAtApproval}>
                <input type="hidden" name="id" value={r.id} />
                <button type="submit" className={styles.ghost} data-testid="reject-cta">
                  Reject
                </button>
              </form>
            </>
          ) : null}
        </div>
      ) : (
        <p className={styles.noAction} data-testid="no-action">
          {r.status === 'submitted'
            ? 'Waiting on a producer.'
            : r.status === 'reviewed'
              ? 'Waiting on the owner.'
              : 'This request is settled.'}
        </p>
      )}
    </section>
  )
}
