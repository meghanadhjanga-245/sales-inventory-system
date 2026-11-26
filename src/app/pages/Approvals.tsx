import { Check, ShieldCheck, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { Alert, Button, Card, EmptyState, Modal, PageHeader, Spinner, textareaClass } from '../components/ui'
import { ApiError, api, type Order } from '../lib/api'
import { useApiData } from '../lib/auth'
import { dateTime, money } from '../lib/format'

export function Approvals() {
  const { data, error, loading, reload } = useApiData((signal) => api.orders.list({ status: 'pending_approval', limit: 100 }, signal))
  const [rejecting, setRejecting] = useState<Order | null>(null)
  const [reason, setReason] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  async function approve(order: Order) {
    setBusyId(order.id)
    setActionError(null)
    try {
      await api.orders.approve(order.id, '')
      setFeedback(`${order.reference} approved — stock allocated and ${order.created_by.name} notified.`)
      reload()
    } catch (err) {
      setActionError(err instanceof ApiError ? `${order.reference}: ${err.message}` : 'Approval failed.')
    } finally {
      setBusyId(null)
    }
  }

  async function reject() {
    if (!rejecting || reason.trim().length < 3) return
    setBusyId(rejecting.id)
    setActionError(null)
    try {
      await api.orders.reject(rejecting.id, reason.trim())
      setFeedback(`${rejecting.reference} rejected — ${rejecting.created_by.name} has been emailed.`)
      setRejecting(null)
      setReason('')
      reload()
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Rejection failed.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Approval workflow"
        title="Approvals"
        description="Orders at or above the approval threshold wait here. Approving re-checks stock under a lock and commits inventory."
      />

      {feedback && (
        <div className="mb-4">
          <Alert tone="green" onDismiss={() => setFeedback(null)}>
            {feedback}
          </Alert>
        </div>
      )}
      {actionError && (
        <div className="mb-4">
          <Alert onDismiss={() => setActionError(null)}>{actionError}</Alert>
        </div>
      )}

      {loading ? (
        <Spinner />
      ) : error ? (
        <Alert>{error}</Alert>
      ) : !data || data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ShieldCheck className="size-5" />}
            title="The queue is clear"
            description="No orders are waiting on a manager decision right now."
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {data.items.map((order) => (
            <Card key={order.id} className="p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link to={`/orders/${order.id}`} className="font-display text-[26px] leading-none hover:text-accent">
                      {order.reference}
                    </Link>
                    <span className="text-[12px] text-faint">·</span>
                    <span className="text-[13px] text-muted">{dateTime(order.created_at)}</span>
                  </div>
                  <p className="mt-2 text-[13.5px]">
                    {order.customer.name}
                    {order.customer.company && <span className="text-muted"> — {order.customer.company}</span>}
                  </p>
                  <p className="mt-0.5 text-[12px] text-faint">
                    Raised by {order.created_by.name} · {order.items.length} lines · threshold {money(order.approval_threshold)}
                  </p>
                  {order.decision_note && <p className="mt-2 max-w-[60ch] text-[12.5px] italic text-muted">“{order.decision_note}”</p>}
                </div>

                <div className="flex shrink-0 items-center gap-4 sm:flex-col sm:items-end">
                  <p className="font-display text-[30px] leading-none tabular-nums">{money(order.total)}</p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" disabled={busyId === order.id} onClick={() => { setRejecting(order); setReason(''); setActionError(null) }}>
                      <X /> Reject
                    </Button>
                    <Button size="sm" loading={busyId === order.id} onClick={() => approve(order)}>
                      <Check /> Approve
                    </Button>
                  </div>
                </div>
              </div>

              <ul className="mt-4 grid gap-x-6 gap-y-1 border-t border-line pt-3 text-[12px] text-muted sm:grid-cols-2">
                {order.items.map((item) => (
                  <li key={item.id} className="flex justify-between gap-4">
                    <span className="truncate">
                      {item.quantity} × {item.name}
                    </span>
                    <span className="shrink-0 tabular-nums">{money(item.line_total)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={rejecting !== null}
        onClose={() => setRejecting(null)}
        title="Reject this order"
        description={rejecting ? `${rejecting.reference} · ${rejecting.customer.name} · ${money(rejecting.total)}` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejecting(null)} disabled={busyId !== null}>
              Keep pending
            </Button>
            <Button variant="danger" loading={busyId !== null} disabled={reason.trim().length < 3} onClick={reject}>
              Reject order
            </Button>
          </>
        }
      >
        <textarea
          rows={4}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={1000}
          placeholder="Reason — this is emailed to the sales rep…"
          className={textareaClass}
          autoFocus
        />
      </Modal>
    </>
  )
}
