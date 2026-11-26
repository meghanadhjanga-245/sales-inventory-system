import { useEffect, useState, type FormEvent } from 'react'

import { Alert, Button, Card, Field, PageHeader, Spinner, inputClass } from '../components/ui'
import { ApiError, api } from '../lib/api'
import { useApiData } from '../lib/auth'
import { dateTime, money } from '../lib/format'

export function SettingsPage() {
  const { data, error, loading, setData } = useApiData((signal) => api.settings.get(signal))
  const [threshold, setThreshold] = useState('')
  const [company, setCompany] = useState('')
  const [managerEmail, setManagerEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!data) return
    setThreshold(String(data.approval_threshold))
    setCompany(data.company_name)
    setManagerEmail(data.manager_email)
  }, [data])

  if (loading) return <Spinner />
  if (error || !data) return <Alert>{error ?? 'Settings could not be loaded.'}</Alert>

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setFormError(null)
    setSaved(false)
    try {
      const updated = await api.settings.update({
        company_name: company.trim(),
        approval_threshold: Number(threshold),
        manager_email: managerEmail.trim(),
      })
      setData(updated)
      setThreshold(String(updated.approval_threshold))
      setSaved(true)
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Settings could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Configuration"
        title="Settings"
        description="The approval rule applies to every new order. Existing orders keep the threshold they were raised under."
      />

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr] lg:items-start">
        <Card className="p-6">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <Field label="Company name">
              <input value={company} onChange={(event) => setCompany(event.target.value)} className={inputClass} required />
            </Field>
            <Field label="Approval threshold" hint="USD — orders at or above this need a manager">
              <input type="number" min="0" step="0.01" value={threshold} onChange={(event) => setThreshold(event.target.value)} className={inputClass} required />
            </Field>
            <Field label="Manager notification email" hint="receives approval requests">
              <input type="email" value={managerEmail} onChange={(event) => setManagerEmail(event.target.value)} className={inputClass} required />
            </Field>

            {formError && <Alert>{formError}</Alert>}
            {saved && <Alert tone="green">Settings saved. New orders use {money(Number(threshold))} as the threshold.</Alert>}

            <div className="flex items-center justify-between gap-4 border-t border-line pt-4">
              <p className="text-[11.5px] text-faint">Last updated {dateTime(data.updated_at)}</p>
              <Button type="submit" loading={busy}>
                Save changes
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-6">
          <h2 className="font-display text-[25px] leading-none">How approval runs</h2>
          <ol className="mt-5 flex flex-col gap-4 text-[12.5px] leading-relaxed text-muted">
            <li>
              <span className="font-medium text-fg">1 · Validate.</span> Products, quantities and stock are checked
              server-side; prices come from the catalogue, not the browser.
            </li>
            <li>
              <span className="font-medium text-fg">2 · Route.</span> Orders at or above the threshold wait in
              <span className="text-fg"> pending approval</span>; managers and the notification email above are alerted.
            </li>
            <li>
              <span className="font-medium text-fg">3 · Decide.</span> A manager approves or rejects. Rejection requires
              a reason and leaves stock untouched.
            </li>
            <li>
              <span className="font-medium text-fg">4 · Commit.</span> Approval locks the product rows, re-checks stock,
              deducts it, writes stock movements and confirms the order — one transaction.
            </li>
            <li>
              <span className="font-medium text-fg">5 · Notify.</span> The rep and the customer receive the outcome by
              email; everything is logged in Notifications.
            </li>
          </ol>
        </Card>
      </div>
    </>
  )
}
