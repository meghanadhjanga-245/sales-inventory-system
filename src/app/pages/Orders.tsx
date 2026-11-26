import { Plus, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'

import { StatusPill } from '../components/StatusPill'
import { Alert, ButtonLink, Card, EmptyState, PageHeader, Spinner, inputClass } from '../components/ui'
import { api, type OrderStatus } from '../lib/api'
import { useApiData } from '../lib/auth'
import { cx } from '../lib/cx'
import { dateShort, money, quantity } from '../lib/format'

const tabs: { key: OrderStatus | ''; label: string }[] = [
  { key: '', label: 'All' },
  { key: 'pending_approval', label: 'Awaiting approval' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'cancelled', label: 'Cancelled' },
]

export function Orders() {
  const [status, setStatus] = useState<OrderStatus | ''>('')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 250)
    return () => clearTimeout(timer)
  }, [search])

  const { data, error, loading } = useApiData(
    (signal) => api.orders.list({ status, q: query, limit: 100 }, signal),
    [status, query],
  )

  const counts = data?.counts
  const total = counts ? Object.values(counts).reduce((sum, value) => sum + value, 0) : 0

  return (
    <>
      <PageHeader
        eyebrow="Sales"
        title="Orders"
        description="Every order carries its approval state. Orders at or above the threshold wait for a manager before stock is allocated."
        actions={
          <ButtonLink to="/orders/new">
            <Plus />
            New order
          </ButtonLink>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="scrollbar-none -mx-1 flex gap-1 overflow-x-auto px-1">
          {tabs.map((tab) => {
            const count = tab.key ? (counts?.[tab.key] ?? 0) : total
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatus(tab.key)}
                className={cx(
                  'inline-flex h-9 shrink-0 items-center gap-2 rounded-[11px] px-3.5 text-[13px] transition-colors',
                  status === tab.key ? 'bg-fg text-bg' : 'text-muted hover:bg-surface-2 hover:text-fg',
                )}
              >
                {tab.label}
                <span className={cx('text-[11px] tabular-nums', status === tab.key ? 'text-bg/60' : 'text-faint')}>{count}</span>
              </button>
            )
          })}
        </div>

        <div className="relative w-full lg:w-[280px]">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search reference or customer"
            aria-label="Search orders"
            className={`${inputClass} pl-10`}
          />
        </div>
      </div>

      {error && <Alert>{error}</Alert>}

      <Card className="overflow-hidden">
        {loading ? (
          <Spinner />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            title="No orders match"
            description="Try a different status or search term, or raise a new order."
            action={
              <ButtonLink to="/orders/new" size="sm">
                <Plus /> New order
              </ButtonLink>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-line text-[10.5px] uppercase tracking-[0.12em] text-faint">
                  <th className="px-5 py-3 font-medium">Order</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Raised by</th>
                  <th className="px-4 py-3 text-right font-medium">Items</th>
                  <th className="px-4 py-3 text-right font-medium">Total</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 text-right font-medium">Placed</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((order) => (
                  <tr key={order.id} className="border-b border-line/70 transition-colors last:border-0 hover:bg-surface-2/40">
                    <td className="px-5 py-3.5">
                      <Link to={`/orders/${order.id}`} className="font-medium tabular-nums hover:text-accent">
                        {order.reference}
                      </Link>
                    </td>
                    <td className="max-w-[220px] px-4 py-3.5">
                      <p className="truncate">{order.customer.name}</p>
                      {order.customer.company && <p className="truncate text-[11.5px] text-faint">{order.customer.company}</p>}
                    </td>
                    <td className="px-4 py-3.5 text-muted">{order.created_by.name}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-muted">{quantity(order.items.length)}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums">{money(order.total)}</td>
                    <td className="px-4 py-3.5">
                      <StatusPill status={order.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right text-muted">{dateShort(order.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
