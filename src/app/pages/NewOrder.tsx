import { ArrowLeft, Minus, Plus, ShoppingBasket, Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'

import { Alert, Button, Card, Field, PageHeader, Spinner, inputClass, selectClass } from '../components/ui'
import { ApiError, api, type Product } from '../lib/api'
import { useApiData } from '../lib/auth'
import { cx } from '../lib/cx'
import { money } from '../lib/format'

type Line = { product_id: number; quantity: number }

export function NewOrder() {
  const navigate = useNavigate()
  const { data, error, loading } = useApiData((signal) =>
    Promise.all([api.products.list({}, signal), api.customers.list({}, signal), api.settings.get(signal)]).then(
      ([products, customers, settings]) => ({ products: products.items, customers: customers.items, settings }),
    ),
  )

  const [customerId, setCustomerId] = useState<number | ''>('')
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [picker, setPicker] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const byId = useMemo(() => new Map((data?.products ?? []).map((product) => [product.id, product])), [data])

  if (loading) return <Spinner label="Loading the catalogue" />
  if (error || !data) return <Alert>{error ?? 'The order form could not be loaded.'}</Alert>

  const available = data.products.filter((product) => product.is_active && !lines.some((line) => line.product_id === product.id))
  const total = lines.reduce((sum, line) => sum + (byId.get(line.product_id)?.unit_price ?? 0) * line.quantity, 0)
  const needsApproval = total >= data.settings.approval_threshold
  const stockProblem = lines.find((line) => line.quantity > (byId.get(line.product_id)?.stock_quantity ?? 0))
  const canSubmit = customerId !== '' && lines.length > 0 && !stockProblem && !submitting

  function addProduct(id: number) {
    if (!id || lines.some((line) => line.product_id === id)) return
    setLines((current) => [...current, { product_id: id, quantity: 1 }])
    setPicker('')
  }

  function updateQuantity(id: number, quantity: number) {
    setLines((current) =>
      current.map((line) => (line.product_id === id ? { ...line, quantity: Math.min(Math.max(1, quantity), 10_000) } : line)),
    )
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!canSubmit) return
    setSubmitting(true)
    setFormError(null)
    try {
      const order = await api.orders.create({
        customer_id: Number(customerId),
        items: lines,
        note: note.trim() || null,
      })
      navigate(`/orders/${order.id}`, { state: { justCreated: true } })
    } catch (err) {
      if (err instanceof ApiError && err.details.length) {
        setFormError(`${err.message} ${err.details.map((issue) => `${issue.name}: ${issue.available} available`).join(' · ')}`)
      } else {
        setFormError(err instanceof ApiError ? err.message : 'The order could not be created.')
      }
      setSubmitting(false)
    }
  }

  return (
    <>
      <Link to="/orders" className="mb-6 inline-flex items-center gap-1.5 text-[12.5px] text-muted transition-colors hover:text-fg">
        <ArrowLeft className="size-3.5" /> Orders
      </Link>

      <PageHeader
        eyebrow="Sales"
        title="New order"
        description="Stock is checked as you build the order. Larger orders route to a manager before inventory is committed."
      />

      <form onSubmit={onSubmit} className="grid gap-4 lg:grid-cols-[1.55fr_1fr] lg:items-start">
        <div className="flex flex-col gap-4">
          <Card className="p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Customer" hint="required">
                <select value={customerId} onChange={(event) => setCustomerId(event.target.value ? Number(event.target.value) : '')} className={selectClass} required>
                  <option value="">Choose a customer…</option>
                  {data.customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                      {customer.company ? ` — ${customer.company}` : ''}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Reference note" hint="optional">
                <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="e.g. Q3 refurbishment" className={inputClass} maxLength={1000} />
              </Field>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between px-6 py-5">
              <h2 className="font-display text-[25px] leading-none">Order lines</h2>
              <span className="text-[12px] text-faint">{lines.length} {lines.length === 1 ? 'line' : 'lines'}</span>
            </div>

            {lines.length === 0 ? (
              <div className="flex flex-col items-center px-6 pb-8 pt-2 text-center">
                <div className="mb-3 grid size-10 place-items-center rounded-control bg-surface-2 text-muted">
                  <ShoppingBasket className="size-4.5" />
                </div>
                <p className="text-[13.5px] text-muted">Add a product to begin.</p>
              </div>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {lines.map((line) => {
                  const product = byId.get(line.product_id)!
                  const over = line.quantity > product.stock_quantity
                  return (
                    <li key={line.product_id} className="flex flex-wrap items-center gap-4 px-6 py-4">
                      <ProductThumb product={product} />
                      <div className="min-w-[150px] flex-1">
                        <p className="text-[13.5px] font-medium">{product.name}</p>
                        <p className="mt-0.5 text-[11.5px] text-faint">
                          {product.sku} · {money(product.unit_price)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          onClick={() => updateQuantity(line.product_id, line.quantity - 1)}
                          className="grid size-8 place-items-center rounded-[9px] border border-line-strong text-muted transition-colors hover:border-fg hover:text-fg"
                        >
                          <Minus className="size-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          value={line.quantity}
                          onChange={(event) => updateQuantity(line.product_id, Number(event.target.value))}
                          aria-label={`Quantity of ${product.name}`}
                          className="h-8 w-14 rounded-[9px] border border-line-strong bg-surface text-center text-[13px] tabular-nums focus:border-fg focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          onClick={() => updateQuantity(line.product_id, line.quantity + 1)}
                          className="grid size-8 place-items-center rounded-[9px] border border-line-strong text-muted transition-colors hover:border-fg hover:text-fg"
                        >
                          <Plus className="size-3.5" />
                        </button>
                      </div>
                      <div className="w-24 text-right">
                        <p className="text-[13px] tabular-nums">{money(product.unit_price * line.quantity)}</p>
                        <p className={cx('text-[11px]', over ? 'text-accent' : 'text-faint')}>
                          {over ? `only ${product.stock_quantity} in stock` : `${product.stock_quantity} available`}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${product.name}`}
                        onClick={() => setLines((current) => current.filter((item) => item.product_id !== line.product_id))}
                        className="grid size-8 place-items-center rounded-full text-faint transition-colors hover:bg-surface-2 hover:text-accent"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}

            <div className="border-t border-line px-6 py-4">
              <select
                value={picker}
                onChange={(event) => {
                  setPicker(event.target.value)
                  addProduct(Number(event.target.value))
                }}
                className={selectClass}
                aria-label="Add a product"
                disabled={available.length === 0}
              >
                <option value="">{available.length ? 'Add a product…' : 'Every product is already on this order'}</option>
                {available.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} — {money(product.unit_price)} ({product.stock_quantity} in stock)
                  </option>
                ))}
              </select>
            </div>
          </Card>
        </div>

        <Card className="p-6 lg:sticky lg:top-6">
          <h2 className="font-display text-[25px] leading-none">Summary</h2>

          <dl className="mt-5 flex flex-col gap-2.5 text-[13px]">
            <div className="flex justify-between">
              <dt className="text-muted">Items</dt>
              <dd className="tabular-nums">{lines.reduce((sum, line) => sum + line.quantity, 0)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Subtotal</dt>
              <dd className="tabular-nums">{money(total)}</dd>
            </div>
            <div className="mt-2 flex items-baseline justify-between border-t border-line pt-3">
              <dt className="text-[13px] text-muted">Total</dt>
              <dd className="font-display text-[28px] leading-none tabular-nums">{money(total)}</dd>
            </div>
          </dl>

          <div className="mt-5">
            {needsApproval ? (
              <Alert tone="amber">
                At or above {money(data.settings.approval_threshold)}, so this order will wait for a manager's approval.
                The manager is notified by email immediately.
              </Alert>
            ) : (
              <Alert tone="green">
                Under {money(data.settings.approval_threshold)} — this order confirms immediately and allocates stock.
              </Alert>
            )}
          </div>

          {formError && (
            <div className="mt-3">
              <Alert onDismiss={() => setFormError(null)}>{formError}</Alert>
            </div>
          )}

          <Button type="submit" loading={submitting} disabled={!canSubmit} className="mt-5 w-full">
            {needsApproval ? 'Submit for approval' : 'Create order'}
          </Button>

          <p className="mt-3 text-center text-[11.5px] leading-relaxed text-faint">
            Prices come from the catalogue at the moment the order is saved.
          </p>
        </Card>
      </form>
    </>
  )
}

function ProductThumb({ product }: { product: Product }) {
  return (
    <div className="image-frame size-11 shrink-0 overflow-hidden rounded-[10px]">
      {product.image_url ? (
        <img src={product.image_url} alt="" className="size-full object-cover" loading="lazy" />
      ) : (
        <div className="grid size-full place-items-center text-[11px] text-muted">{product.sku.slice(0, 2)}</div>
      )}
    </div>
  )
}
