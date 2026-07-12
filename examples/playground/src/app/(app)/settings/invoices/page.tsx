import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import { money } from '@/lib/approvals'
import styles from './invoices.module.scss'

interface Invoice {
  id: string
  number: string
  amount_cents: number
  status: 'paid' | 'open' | 'failed'
  issued_at: string
}

export default async function InvoicesPage() {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  // The chrome check mirrors RLS (invoices_select is owner/admin only); a
  // producer poking the URL directly gets zero rows either way.
  if (!ctx.can.seeInvoices) {
    return (
      <section>
        <header className={styles.head}>
          <h1>Invoices</h1>
        </header>
        <div className={styles.blocked} data-testid="invoices-not-available">
          <p>Billing history is owner/admin territory. Same org, different rows.</p>
        </div>
      </section>
    )
  }

  const supabase = await createClient()
  const { data: invoices } = await supabase
    .from('invoices')
    .select('*')
    .order('issued_at', { ascending: false })
    .returns<Invoice[]>()

  return (
    <section>
      <header className={styles.head}>
        <h1>Invoices</h1>
        <p className={styles.sub}>{ctx.org.name} · billing history</p>
      </header>

      {invoices && invoices.length > 0 ? (
        <table className={styles.table} data-testid="invoices-list">
          <thead>
            <tr>
              <th>Number</th>
              <th>Issued</th>
              <th>Amount</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr key={inv.id} data-testid="invoice-row" data-status={inv.status}>
                <td className={styles.mono}>{inv.number}</td>
                <td>{inv.issued_at}</td>
                <td className={styles.mono}>{money(inv.amount_cents)}</td>
                <td>
                  <span className={styles.status} data-status={inv.status}>
                    {inv.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className={styles.empty} data-testid="invoices-empty">
          <p>No invoices yet.</p>
        </div>
      )}
    </section>
  )
}
