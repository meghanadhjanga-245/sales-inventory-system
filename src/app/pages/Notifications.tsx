import { ChevronDown, Mail } from 'lucide-react'
import { useState } from 'react'

import { Alert, Card, EmptyState, PageHeader, Pill, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { useApiData } from '../lib/auth'
import { cx } from '../lib/cx'
import { dateTime } from '../lib/format'

const categoryLabel: Record<string, string> = {
  approval_request: 'Approval request',
  order_approved: 'Approved',
  order_rejected: 'Rejected',
  order_confirmation: 'Confirmation',
  notification: 'Notification',
}

export function Notifications() {
  const { data, error, loading } = useApiData((signal) => api.notifications(signal))
  const [openId, setOpenId] = useState<number | null>(null)

  return (
    <>
      <PageHeader
        eyebrow="Email outbox"
        title="Notifications"
        description="Every message the API rendered for this workflow — approval requests to managers and decisions back to the sales rep and customer."
      />

      <div className="mb-4">
        <Alert tone="amber">
          With <code className="rounded bg-black/5 px-1">SMTP_HOST</code> empty, messages are rendered and stored here as
          <span className="font-medium"> simulated</span> instead of delivered. Configure SMTP in{' '}
          <code className="rounded bg-black/5 px-1">backend/.env</code> to send them for real.
        </Alert>
      </div>

      {loading ? (
        <Spinner />
      ) : error ? (
        <Alert>{error}</Alert>
      ) : !data || data.length === 0 ? (
        <Card>
          <EmptyState icon={<Mail className="size-5" />} title="No messages yet" description="Raise an order above the approval threshold to see the first email." />
        </Card>
      ) : (
        <div className="flex flex-col gap-2.5">
          {data.map((email) => {
            const open = openId === email.id
            return (
              <Card key={email.id} className="overflow-hidden">
                <button type="button" onClick={() => setOpenId(open ? null : email.id)} className="flex w-full items-start gap-4 px-5 py-4 text-left sm:px-6">
                  <div className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-muted">
                    <Mail className="size-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium">{email.subject}</p>
                    <p className="mt-0.5 truncate text-[12px] text-muted">
                      to {email.to_email} · {dateTime(email.created_at)}
                      {email.order_id ? ` · order #${email.order_id}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <Pill tone={email.status === 'sent' ? 'green' : email.status === 'failed' ? 'red' : 'grey'}>
                      {email.status === 'simulated' ? 'Simulated' : email.status === 'sent' ? 'Sent' : 'Failed'}
                    </Pill>
                    <span className="hidden text-[11.5px] text-faint sm:inline">{categoryLabel[email.category] ?? email.category}</span>
                    <ChevronDown className={cx('size-4 text-faint transition-transform', open && 'rotate-180')} />
                  </div>
                </button>
                {open && (
                  <div className="border-t border-line bg-surface/50 px-5 py-5 sm:px-6">
                    {email.error && (
                      <div className="mb-3">
                        <Alert>{email.error}</Alert>
                      </div>
                    )}
                    <pre className="whitespace-pre-wrap font-sans text-[12.5px] leading-relaxed text-muted">{email.body}</pre>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}
    </>
  )
}
