import { ArrowRight, ArrowUpRight, Boxes, Plus, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'

import { RankBars, RevenueBars } from '../components/charts'
import { StatusPill } from '../components/StatusPill'
import { Alert, ButtonLink, Card, EmptyState, PageHeader, Pill, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { useApiData, useAuth } from '../lib/auth'
import { compactMoney, dateShort, money, quantity, relativeDays } from '../lib/format'

function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function Stat({ label, value, note, accent }: { label: string; value: string; note?: string; accent?: boolean }) {
  return (
    <Card className="p-5">
      <p className="text-[11.5px] uppercase tracking-[0.13em] text-faint">{label}</p>
      <p className={`mt-3 font-display text-[34px] leading-none ${accent ? 'text-accent' : ''}`}>{value}</p>
      {note && <p className="mt-2 text-[12px] text-muted">{note}</p>}
    </Card>
  )
}

export function Dashboard() {
  const { user } = useAuth()
  const { data, error, loading } = useApiData((signal) =>
    Promise.all([api.dashboard(signal), api.orders.list({ status: 'pending_approval', limit: 4 }, signal)]).then(
      ([summary, pending]) => ({ summary, pending: pending.items }),
    ),
  )

  if (loading) return <Spinner label="Reading the books" />
  if (error || !data) return <Alert>{error ?? 'The dashboard could not be loaded.'}</Alert>

  const { summary, pending } = data
  const averageOrder = summary.confirmed_orders ? summary.revenue / summary.confirmed_orders : 0
  const firstName = user?.name.split(' ')[0] ?? 'there'

  return (
    <>
      <PageHeader
        eyebrow={new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())}
        title={`${greeting()}, ${firstName}`}
        description="A reading of the last two weeks of trade — what sold, what is waiting on a decision, and what needs reordering."
        actions={
          <>
            {summary.pending_approvals > 0 && (
              <ButtonLink to="/approvals" variant="secondary">
                Review approvals
                <ArrowRight />
              </ButtonLink>
            )}
            <ButtonLink to="/orders/new">
              <Plus />
              New order
            </ButtonLink>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Confirmed revenue" value={compactMoney(summary.revenue)} note={`${summary.confirmed_orders} confirmed orders`} />
        <Stat label="Last 30 days" value={compactMoney(summary.revenue_30d)} note="Confirmed sales value" />
        <Stat
          label="Awaiting approval"
          value={String(summary.pending_approvals)}
          note={summary.pending_approvals ? 'Manager decision needed' : 'Nothing in the queue'}
          accent={summary.pending_approvals > 0}
        />
        <Stat label="Stock on hand" value={compactMoney(summary.inventory_value)} note={`${summary.low_stock_count} lines at or below reorder`} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="flex flex-col gap-4">
          <Card className="p-6">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-[26px] leading-none">Revenue, last 14 days</h2>
                <p className="mt-1.5 text-[12.5px] text-muted">Confirmed orders, by day placed</p>
              </div>
              <div className="text-right">
                <p className="font-display text-[24px] leading-none">{compactMoney(summary.revenue_30d)}</p>
                <p className="text-[11px] text-faint">rolling 30 days</p>
              </div>
            </div>
            <RevenueBars points={summary.revenue_trend} />
            <div className="mt-6 grid grid-cols-3 gap-4 border-t border-line pt-5">
              <div>
                <p className="text-[11px] uppercase tracking-[0.12em] text-faint">Avg. order</p>
                <p className="mt-1.5 text-[15px] tabular-nums">{money(averageOrder)}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.12em] text-faint">Total orders</p>
                <p className="mt-1.5 text-[15px] tabular-nums">{quantity(summary.total_orders)}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.12em] text-faint">Rejected</p>
                <p className="mt-1.5 text-[15px] tabular-nums">{summary.status_counts.rejected}</p>
              </div>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between px-6 py-5">
              <h2 className="font-display text-[26px] leading-none">Recent orders</h2>
              <Link to="/orders" className="inline-flex items-center gap-1 text-[12.5px] text-muted transition-colors hover:text-fg">
                All orders <ArrowUpRight className="size-3.5" />
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-[13px]">
                <thead>
                  <tr className="border-y border-line text-[10.5px] uppercase tracking-[0.12em] text-faint">
                    <th className="px-6 py-2.5 font-medium">Order</th>
                    <th className="px-4 py-2.5 font-medium">Customer</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 text-right font-medium">Total</th>
                    <th className="px-6 py-2.5 text-right font-medium">Placed</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.recent_orders.map((order) => (
                    <tr key={order.id} className="border-b border-line/70 last:border-0 hover:bg-surface-2/40">
                      <td className="px-6 py-3">
                        <Link to={`/orders/${order.id}`} className="font-medium tabular-nums hover:text-accent">
                          {order.reference}
                        </Link>
                      </td>
                      <td className="max-w-[190px] truncate px-4 py-3 text-muted">{order.customer.name}</td>
                      <td className="px-4 py-3">
                        <StatusPill status={order.status} />
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{money(order.total)}</td>
                      <td className="px-6 py-3 text-right text-muted">{relativeDays(order.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card className="p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-[24px] leading-none">Needs approval</h2>
              <Pill tone={summary.pending_approvals ? 'amber' : 'grey'}>{summary.pending_approvals}</Pill>
            </div>
            {pending.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-muted">The queue is clear.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {pending.map((order) => (
                  <li key={order.id}>
                    <Link to={`/orders/${order.id}`} className="group flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium group-hover:text-accent">{order.customer.name}</p>
                        <p className="mt-0.5 text-[11.5px] text-faint">
                          {order.reference} · {dateShort(order.created_at)}
                        </p>
                      </div>
                      <span className="shrink-0 text-[13px] tabular-nums">{money(order.total)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link to="/approvals" className="mt-4 inline-flex items-center gap-1 text-[12.5px] text-muted transition-colors hover:text-fg">
              Open approvals <ArrowUpRight className="size-3.5" />
            </Link>
          </Card>

          <Card className="p-6">
            <h2 className="mb-4 font-display text-[24px] leading-none">Top products</h2>
            {summary.top_products.length === 0 ? (
              <p className="py-4 text-center text-[12.5px] text-muted">No confirmed sales yet.</p>
            ) : (
              <RankBars
                rows={summary.top_products.map((product) => ({
                  label: product.name,
                  value: product.revenue,
                  caption: `${quantity(product.quantity)} units`,
                }))}
              />
            )}
          </Card>

          <Card className="p-6">
            <div className="mb-4 flex items-center gap-2">
              <TriangleAlert className="size-4 text-[#b98221]" />
              <h2 className="font-display text-[24px] leading-none">Reorder soon</h2>
            </div>
            {summary.low_stock.length === 0 ? (
              <p className="py-4 text-center text-[12.5px] text-muted">Every line is comfortably stocked.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {summary.low_stock.map((product) => (
                  <li key={product.id} className="flex items-center justify-between gap-3 py-2.5 text-[12.5px]">
                    <span className="min-w-0 truncate">{product.name}</span>
                    <Pill tone={product.stock_quantity === 0 ? 'red' : 'amber'} dot={false}>
                      {product.stock_quantity === 0 ? 'Out' : `${product.stock_quantity} left`}
                    </Pill>
                  </li>
                ))}
              </ul>
            )}
            <Link to="/products" className="mt-4 inline-flex items-center gap-1 text-[12.5px] text-muted transition-colors hover:text-fg">
              <Boxes className="size-3.5" /> Manage inventory
            </Link>
          </Card>
        </div>
      </div>

      {summary.recent_orders.length === 0 && <EmptyState title="No orders yet" description="Create the first sales order to see the dashboard come alive." />}
    </>
  )
}
