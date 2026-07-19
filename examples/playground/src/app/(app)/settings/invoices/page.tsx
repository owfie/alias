import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import { money } from '@/lib/format'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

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
  // lead poking the URL directly gets zero rows either way.
  if (!ctx.can.seeInvoices) {
    return (
      <>
        <PageHeader title="Invoices" />
        <div className="grid flex-1 place-items-center" data-testid="invoices-not-available">
          <p className="max-w-64 text-center text-xs text-muted-foreground">
            Billing history is owner/admin territory. Same workspace, different rows.
          </p>
        </div>
      </>
    )
  }

  const supabase = await createClient()
  const { data: invoices } = await supabase
    .from('invoices')
    .select('*')
    .order('issued_at', { ascending: false })
    .returns<Invoice[]>()

  return (
    <>
      <PageHeader title="Invoices" meta={<span>{ctx.org.name} · billing history</span>} />

      {invoices && invoices.length > 0 ? (
        <table className="mx-4 my-3 max-w-2xl text-[13px]" data-testid="invoices-list">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2 font-medium">Number</th>
              <th className="py-2 font-medium">Issued</th>
              <th className="py-2 font-medium">Amount</th>
              <th className="py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr key={inv.id} className="border-b" data-testid="invoice-row" data-status={inv.status}>
                <td className="py-2 tabular-nums">{inv.number}</td>
                <td className="py-2 text-muted-foreground">{inv.issued_at}</td>
                <td className="py-2 tabular-nums">{money(inv.amount_cents)}</td>
                <td className="py-2">
                  <Badge
                    variant="outline"
                    data-status={inv.status}
                    className={cn(
                      'h-[18px] rounded px-1.5 text-[10px] font-medium',
                      inv.status === 'paid' && 'text-muted-foreground',
                      inv.status === 'failed' && 'border-destructive/40 text-destructive',
                      inv.status === 'open' && 'border-amber-500/40 text-amber-600',
                    )}
                  >
                    {inv.status}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="grid flex-1 place-items-center" data-testid="invoices-empty">
          <p className="text-xs text-muted-foreground">No invoices yet.</p>
        </div>
      )}
    </>
  )
}
