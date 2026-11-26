import { ArrowLeft, Check, Mail, ShieldCheck, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'

import { StatusPill } from '../components/StatusPill'
import { Alert, Button, Card, Modal, PageHeader, Spinner, textareaClass } from '../components/ui'
import { ApiError, api } from '../lib/api'
import { useApiData, useAuth } from '../lib/auth'
import { dateTime, money, quantity } from '../lib/format'

type Action = 'approve' | 'reject' | 'cancel'

export function OrderDetail() {
  const { orderId } = useParams()
  const id = Number(orderId)
  const { user } = useAuth()
  const location = useLocation()
  const justCreated = Boolean((location.state as { justCreated?: boolean } | null)?.justCreated)

  const { data: order, error, loading, setData } = useApiData((signal) => api.orders.get(id, signal), [id])
  const [action, setAction] = useState<Action | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  if (loading) return <Spinner label="Loading the order" />
  if (error || !order) {
    return (
      <div className="py-10">
        <Alert>{error ?? 'That order does not exist.'}</Alert>
        <Link to="/orders" className="mt-5 inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-fg">
          <ArrowLeft className="size-3.5" /> Back to orders
        </Link>
      </div>
    )
  }

  const isManager = user?.role !== 'sales'
  const canDecide = isManager && order.status === 'pending_approval'
  const canCancel = order.status === 'pending_approval' || order.status === 'confirmed'

  async function submit() {
    if (!action) return
    setBusy(true)
    setActionError(null)
    try {
      const updated =
        action === 'approve'
          ? await api.orders.approve(order!.id, note)
          : action === 'reject'
            ? await api.orders.reject(order!.id, note)
            : await api.orders.cancel(order!.id, note)
      setData(updated)
      setFeedback(
        action === 'approve'
          ? `${updated.reference} approved. Stock has been allocated and the customer has been emailed.`
          : action === 'reject'
            ? `${updated.reference} rejected. ${updated.created_by.name} has been notified by email.`
            : `${updated.reference} cancelled.${updated.status === 'cancelled' ? ' Any allocated stock has been returned.' : ''}`,
      )
      setAction(null)
      setNote('')
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'That action did not go through.')
    } finally {
      setBusy(false)
    }
  }

  const dialogCopy = {
    approve: {
      title: 'Approve this order',
      description: 'Stock is re-checked under a lock, then deducted and the order confirmed.',
      confirm: 'Approve order',
      placeholder: 'Optional note for the sales rep…',
      variant: 'primary' as const,
    },
    reject: {
      title: 'Reject this order',
      description: 'The sales rep is emailed your reason. Inventory stays untouched.',
      confirm: 'Reject order',
      placeholder: 'Reason (required)…',
      variant: 'danger' as const,
    },
    cancel: {
      title: 'Cancel this order',
      description: order.status === 'confirmed' ? 'The allocated stock will be returned to inventory.' : 'The order will be closed without touching stock.',
      confirm: 'Cancel order',
      placeholder: 'Reason (optional)…',
      variant: 'danger' as const,
    },
  }

  const noteInvalid = action === 'reject' && note.trim().length < 3

  return (
    <>
      <Link to="/orders" className="mb-6 inline-flex items-center gap-1.5 text-[12.5px] text-muted transition-colors hover:text-fg">
        <ArrowLeft className="size-3.5" /> Orders
      </Link>

      <PageHeader
        eyebrow={`Placed ${dateTime(order.created_at)}`}
        title={order.reference}
        description={`${order.customer.name} · ${quantity(order.items.length)} ${order.items.length === 1 ? 'line' : 'lines'} · ${money(order.total)}`}
        actions={
          <>
            <StatusPill status={order.status} />
            {canDecide && (
              <>
                <Button variant="secondary" onClick={() => { setAction('reject'); setActionError(null) }}>
                  <X /> Reject
                </Button>
                <Button onClick={() => { setAction('approve'); setActionError(null) }}>
                  <Check /> Approve
                </Button>
              </>
            )}
            {canCancel && (!canDecide || user?.role === 'admin') && (
              <Button variant="ghost" onClick={() => { setAction('cancel'); setActionError(null) }}>
                Cancel order
              </Button>
            )}
          </>
        }
      />

      {justCreated && !feedback && (
        <div className="mb-4">
          <Alert tone={order.status === 'pending_approval' ? 'amber' : 'green'}>
            {order.status === 'pending_approval'
              ? `Order created. It is at or above ${money(order.approval_threshold)}, so a manager has been emailed for approval. Inventory is committed only once approved.`
              : 'Order created and confirmed. Stock has been allocated and the customer has been emailed a confirmation.'}
          </Alert>
        </div>
      )}
      {feedback && (
        <div className="mb-4">
          <Alert tone="green" onDismiss={() => setFeedback(null)}>
            {feedback}
          </Alert>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr] lg:items-start">
        <div className="flex flex-col gap-4">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between px-6 py-5">
              <h2 className="font-display text-[25px] leading-none">Items</h2>
              <span className="text-[12px] text-faint">{order.reference}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-[13px]">
                <thead>
                  <tr className="border-y border-line text-[10.5px] uppercase tracking-[0.12em] text-faint">
                    <th className="px-6 py-2.5 font-medium">Product</th>
                    <th className="px-4 py-2.5 text-right font-medium">Qty</th>
                    <th className="px-4 py-2.5 text-right font-medium">Unit price</th>
                    <th className="px-6 py-2.5 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => (
                    <tr key={item.id} className="border-b border-line/70 last:border-0">
                      <td className="px-6 py-3.5">
                        <p>{item.name}</p>
                        <p className="mt-0.5 text-[11.5px] text-faint">{item.sku}</p>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">{item.quantity}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-muted">{money(item.unit_price)}</td>
                      <td className="px-6 py-3.5 text-right tabular-nums">{money(item.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col items-end gap-2 border-t border-line px-6 py-5 text-[13px]">
              <div className="flex w-full max-w-[260px] justify-between text-muted">
                <span>Subtotal</span>
                <span className="tabular-nums">{money(order.subtotal)}</span>
              </div>
              <div className="flex w-full max-w-[260px] items-baseline justify-between border-t border-line pt-2.5">
                <span>Total</span>
                <span className="font-display text-[27px] leading-none tabular-nums">{money(order.total)}</span>
              </div>
            </div>
          </Card>

          {order.decision_note && (
            <Card className="p-6">
              <p className="mb-1 text-[11.5px] uppercase tracking-[0.13em] text-faint">
                {order.status === 'rejected' ? 'Rejection reason' : 'Note'}
              </p>
              <p className="text-[13.5px] leading-relaxed">{order.decision_note}</p>
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <Card className="p-6">
            <h2 className="font-display text-[23px] leading-none">Customer</h2>
            <p className="mt-3 text-[14px] font-medium">{order.customer.name}</p>
            {order.customer.company && <p className="text-[12.5px] text-muted">{order.customer.company}</p>}
            <a href={`mailto:${order.customer.email}`} className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-accent">
              <Mail className="size-3.5" /> {order.customer.email}
            </a>
          </Card>

          <Card className="p-6">
            <h2 className="font-display text-[23px] leading-none">Workflow</h2>
            <dl className="mt-4 flex flex-col gap-3 text-[12.5px]">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Raised by</dt>
                <dd className="text-right">{order.created_by.name}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Approval rule</dt>
                <dd className="text-right tabular-nums">≥ {money(order.approval_threshold)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Approval needed</dt>
                <dd className="text-right">{order.requires_approval ? 'Yes' : 'No'}</dd>
              </div>
              {order.approved_by && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Decided by</dt>
                  <dd className="text-right">{order.approved_by.name}</dd>
                </div>
              )}
              {order.approved_at && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Decided</dt>
                  <dd className="text-right">{dateTime(order.approved_at)}</dd>
                </div>
              )}
              {order.confirmed_at && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Stock allocated</dt>
                  <dd className="text-right">{dateTime(order.confirmed_at)}</dd>
                </div>
              )}
            </dl>
          </Card>

          {canDecide && (
            <Card className="border-[#ecdcc0] bg-[#fbf3e4] p-6">
              <div className="flex items-center gap-2 text-[#7d5716]">
                <ShieldCheck className="size-4" />
                <p className="text-[12px] font-medium uppercase tracking-[0.12em]">Manager decision required</p>
              </div>
              <p className="mt-2.5 text-[12.5px] leading-relaxed text-[#7d5716]">
                Approving commits stock to this order and confirms it. Rejecting closes it and notifies the rep.
              </p>
            </Card>
          )}
        </div>
      </div>

      <Modal
        open={action !== null}
        onClose={() => setAction(null)}
        title={action ? dialogCopy[action].title : ''}
        description={action ? dialogCopy[action].description : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAction(null)} disabled={busy}>
              Keep as is
            </Button>
            <Button variant={action ? dialogCopy[action].variant : 'primary'} loading={busy} disabled={noteInvalid} onClick={submit}>
              {action ? dialogCopy[action].confirm : 'Confirm'}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={4}
            maxLength={1000}
            placeholder={action ? dialogCopy[action].placeholder : ''}
            className={textareaClass}
            autoFocus
          />
          {actionError && <Alert>{actionError}</Alert>}
          {noteInvalid && <p className="text-[12px] text-muted">Add at least a few words so the rep understands the decision.</p>}
        </div>
      </Modal>
    </>
  )
}
