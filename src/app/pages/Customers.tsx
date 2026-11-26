import { Mail, MapPin, Plus, Search } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'

import { Alert, Button, Card, EmptyState, Field, Modal, PageHeader, Spinner, inputClass, textareaClass } from '../components/ui'
import { ApiError, api } from '../lib/api'
import { useApiData } from '../lib/auth'
import { dateFull, initials } from '../lib/format'

export function Customers() {
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 250)
    return () => clearTimeout(timer)
  }, [search])

  const { data, error, loading, reload } = useApiData((signal) => api.customers.list({ q: query }, signal), [query])

  return (
    <>
      <PageHeader
        eyebrow="Directory"
        title="Customers"
        description="The accounts you sell to. Each order is tied to a customer, and they receive the confirmation email."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> Add customer
          </Button>
        }
      />

      <div className="relative mb-4 max-w-[360px]">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search name, company or email"
          aria-label="Search customers"
          className={`${inputClass} pl-10`}
        />
      </div>

      {error && <Alert>{error}</Alert>}

      {loading ? (
        <Spinner />
      ) : !data || data.items.length === 0 ? (
        <Card>
          <EmptyState title="No customers yet" description="Add your first account to start raising orders." />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.items.map((customer) => (
            <Card key={customer.id} className="p-5">
              <div className="flex items-start gap-3">
                <div className="round grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-[12px] font-semibold text-muted">
                  {initials(customer.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium">{customer.name}</p>
                  <p className="truncate text-[12px] text-muted">{customer.company ?? 'Independent'}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-col gap-1.5 text-[12px] text-muted">
                <a href={`mailto:${customer.email}`} className="flex items-center gap-2 truncate hover:text-accent">
                  <Mail className="size-3.5 shrink-0 text-faint" />
                  <span className="truncate">{customer.email}</span>
                </a>
                {customer.city && (
                  <span className="flex items-center gap-2">
                    <MapPin className="size-3.5 shrink-0 text-faint" />
                    {customer.city}
                  </span>
                )}
              </div>
              <p className="mt-4 border-t border-line pt-3 text-[11px] text-faint">Customer since {dateFull(customer.created_at)}</p>
            </Card>
          ))}
        </div>
      )}

      {creating && <CustomerDialog onClose={() => setCreating(false)} onSaved={reload} />}
    </>
  )
}

function CustomerDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ name: '', email: '', company: '', city: '', phone: '', notes: '' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }))

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api.customers.create({
        name: form.name.trim(),
        email: form.email.trim(),
        company: form.company.trim() || null,
        city: form.city.trim() || null,
        phone: form.phone.trim() || null,
        notes: form.notes.trim() || null,
      })
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The customer could not be saved.')
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Add customer"
      description="The email address receives order confirmations."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="customer-form" loading={busy}>
            Add customer
          </Button>
        </>
      }
    >
      <form id="customer-form" onSubmit={submit} className="flex flex-col gap-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Contact name" hint="required">
            <input required value={form.name} onChange={set('name')} className={inputClass} placeholder="Rowan Ellis" />
          </Field>
          <Field label="Email" hint="required">
            <input required type="email" value={form.email} onChange={set('email')} className={inputClass} placeholder="buyer@account.test" />
          </Field>
          <Field label="Company">
            <input value={form.company} onChange={set('company')} className={inputClass} placeholder="Harbor & Pine" />
          </Field>
          <Field label="City">
            <input value={form.city} onChange={set('city')} className={inputClass} placeholder="Portland" />
          </Field>
          <Field label="Phone" className="sm:col-span-2">
            <input value={form.phone} onChange={set('phone')} className={inputClass} placeholder="+1 555 0142" />
          </Field>
        </div>
        <Field label="Notes">
          <textarea rows={3} value={form.notes} onChange={set('notes')} className={textareaClass} placeholder="Buying terms, delivery preferences…" />
        </Field>
        {error && <Alert>{error}</Alert>}
      </form>
    </Modal>
  )
}
