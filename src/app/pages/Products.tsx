import { PackagePlus, Pencil, Plus, Search, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'

import { StockMeter } from '../components/charts'
import { Alert, Button, Card, EmptyState, Field, Modal, PageHeader, Pill, Spinner, inputClass, selectClass } from '../components/ui'
import { ApiError, api, type Product } from '../lib/api'
import { useApiData, useAuth } from '../lib/auth'
import { cx } from '../lib/cx'
import { money, quantity, stockTone } from '../lib/format'

type Draft = {
  id?: number
  sku: string
  name: string
  category: string
  unit_price: string
  cost_price: string
  stock_quantity: string
  reorder_level: string
}

const emptyDraft: Draft = { sku: '', name: '', category: '', unit_price: '', cost_price: '', stock_quantity: '0', reorder_level: '0' }

export function Products() {
  const { user } = useAuth()
  const isManager = user?.role !== 'sales'

  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [lowOnly, setLowOnly] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 250)
    return () => clearTimeout(timer)
  }, [search])

  const { data, error, loading, reload } = useApiData(
    (signal) => api.products.list({ q: query, category, low_stock: lowOnly }, signal),
    [query, category, lowOnly],
  )

  const [draft, setDraft] = useState<Draft | null>(null)
  const [adjusting, setAdjusting] = useState<Product | null>(null)

  return (
    <>
      <PageHeader
        eyebrow="Inventory"
        title="Products"
        description="The catalogue behind every order. Stock moves are recorded against each product, and low lines surface here first."
        actions={
          isManager ? (
            <Button onClick={() => setDraft({ ...emptyDraft })}>
              <Plus /> Add product
            </Button>
          ) : undefined
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name or SKU"
            aria-label="Search products"
            className={`${inputClass} pl-10`}
          />
        </div>
        <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter by category" className={`${selectClass} lg:w-[190px]`}>
          <option value="">All categories</option>
          {data?.categories.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setLowOnly((value) => !value)}
          className={cx(
            'inline-flex h-11 items-center gap-2 rounded-control border px-4 text-[13px] transition-colors',
            lowOnly ? 'border-fg bg-fg text-bg' : 'border-line-strong text-muted hover:border-fg hover:text-fg',
          )}
        >
          <SlidersHorizontal className="size-4" />
          Low stock only
        </button>
      </div>

      {error && <Alert>{error}</Alert>}

      <Card className="overflow-hidden">
        {loading ? (
          <Spinner />
        ) : !data || data.items.length === 0 ? (
          <EmptyState title="Nothing in this view" description="Adjust the filters, or add a product to the catalogue." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-line text-[10.5px] uppercase tracking-[0.12em] text-faint">
                  <th className="px-5 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 text-right font-medium">Price</th>
                  <th className="px-4 py-3 text-right font-medium">Cost</th>
                  <th className="px-4 py-3 font-medium">On hand</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((product) => {
                  const tone = stockTone(product.stock_quantity, product.reorder_level)
                  return (
                    <tr key={product.id} className="border-b border-line/70 last:border-0 hover:bg-surface-2/40">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="image-frame size-10 shrink-0 overflow-hidden rounded-[9px]">
                            {product.image_url ? (
                              <img src={product.image_url} alt="" className="size-full object-cover" loading="lazy" />
                            ) : (
                              <div className="grid size-full place-items-center text-[10px] text-muted">{product.sku.slice(0, 2)}</div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium">{product.name}</p>
                            <p className="mt-0.5 text-[11.5px] text-faint">
                              {product.sku}
                              {!product.is_active && ' · inactive'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-muted">{product.category}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums">{money(product.unit_price)}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-muted">{money(product.cost_price)}</td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <StockMeter stock={product.stock_quantity} reorder={product.reorder_level} />
                          <span className="tabular-nums">{quantity(product.stock_quantity)}</span>
                          <Pill tone={tone} dot={false}>
                            {product.stock_quantity === 0 ? 'Out' : tone === 'amber' ? 'Low' : 'OK'}
                          </Pill>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setAdjusting(product)}
                            disabled={!isManager}
                            className="inline-flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-[12px] text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-40"
                          >
                            <PackagePlus className="size-3.5" /> Stock
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft({
                                id: product.id,
                                sku: product.sku,
                                name: product.name,
                                category: product.category,
                                unit_price: product.unit_price.toFixed(2),
                                cost_price: product.cost_price.toFixed(2),
                                stock_quantity: String(product.stock_quantity),
                                reorder_level: String(product.reorder_level),
                              })
                            }
                            disabled={!isManager}
                            className="inline-flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-[12px] text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-40"
                          >
                            <Pencil className="size-3.5" /> Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {data && (
        <p className="mt-3 text-[11.5px] text-faint">
          {data.total} products · stock value {money(data.items.reduce((sum, product) => sum + product.stock_quantity * product.cost_price, 0))}
        </p>
      )}

      {draft && <ProductDialog draft={draft} categories={data?.categories ?? []} onClose={() => setDraft(null)} onSaved={reload} />}
      {adjusting && <StockDialog product={adjusting} onClose={() => setAdjusting(null)} onSaved={reload} />}
    </>
  )
}

function ProductDialog({
  draft,
  categories,
  onClose,
  onSaved,
}: {
  draft: Draft
  categories: string[]
  onClose: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState(draft)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const isEdit = Boolean(form.id)

  const set = (key: keyof Draft, value: string) => setForm((current) => ({ ...current, [key]: value }))

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      category: form.category.trim(),
      unit_price: Number(form.unit_price),
      cost_price: Number(form.cost_price || 0),
      reorder_level: Number(form.reorder_level || 0),
    }
    if (!isEdit) {
      payload.sku = form.sku.trim()
      payload.stock_quantity = Number(form.stock_quantity || 0)
    }
    try {
      if (isEdit) await api.products.update(form.id!, payload)
      else await api.products.create(payload)
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The product could not be saved.')
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? 'Edit product' : 'Add product'}
      description={isEdit ? form.sku : 'Opening stock is recorded as an intake movement.'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="product-form" loading={busy}>
            {isEdit ? 'Save changes' : 'Add product'}
          </Button>
        </>
      }
    >
      <form id="product-form" onSubmit={submit} className="flex flex-col gap-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          {!isEdit && (
            <Field label="SKU" hint="required">
              <input required value={form.sku} onChange={(event) => set('sku', event.target.value)} className={inputClass} placeholder="NW-CER-06" />
            </Field>
          )}
          <Field label="Name" hint="required" className={isEdit ? 'sm:col-span-2' : ''}>
            <input required value={form.name} onChange={(event) => set('name', event.target.value)} className={inputClass} placeholder="Stoneware plate" />
          </Field>
          <Field label="Category" hint="required">
            <input required list="product-categories" value={form.category} onChange={(event) => set('category', event.target.value)} className={inputClass} placeholder="Ceramics" />
          </Field>
          <Field label="Sell price" hint="USD">
            <input required type="number" min="0" step="0.01" value={form.unit_price} onChange={(event) => set('unit_price', event.target.value)} className={inputClass} />
          </Field>
          <Field label="Cost price" hint="USD">
            <input type="number" min="0" step="0.01" value={form.cost_price} onChange={(event) => set('cost_price', event.target.value)} className={inputClass} />
          </Field>
          <Field label="Reorder level">
            <input type="number" min="0" value={form.reorder_level} onChange={(event) => set('reorder_level', event.target.value)} className={inputClass} />
          </Field>
          {!isEdit && (
            <Field label="Opening stock">
              <input type="number" min="0" value={form.stock_quantity} onChange={(event) => set('stock_quantity', event.target.value)} className={inputClass} />
            </Field>
          )}
        </div>
        <datalist id="product-categories">
          {categories.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
        {error && <Alert>{error}</Alert>}
      </form>
    </Modal>
  )
}

function StockDialog({ product, onClose, onSaved }: { product: Product; onClose: () => void; onSaved: () => void }) {
  const [direction, setDirection] = useState<'in' | 'out'>('in')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const delta = (direction === 'in' ? 1 : -1) * Math.floor(Number(amount) || 0)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!delta) {
      setError('Enter a quantity above zero.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.products.adjust(product.id, { quantity: delta, reason: reason.trim() })
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The adjustment could not be saved.')
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Adjust stock"
      description={`${product.name} · ${product.stock_quantity} on hand`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="stock-form" loading={busy}>
            Record movement
          </Button>
        </>
      }
    >
      <form id="stock-form" onSubmit={submit} className="flex flex-col gap-3.5">
        <div className="grid grid-cols-2 gap-2">
          {(['in', 'out'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setDirection(option)}
              className={cx(
                'h-11 rounded-control border text-[13px] transition-colors',
                direction === option ? 'border-fg bg-fg text-bg' : 'border-line-strong text-muted hover:border-fg hover:text-fg',
              )}
            >
              {option === 'in' ? 'Receive stock' : 'Write off'}
            </button>
          ))}
        </div>
        <Field label="Quantity">
          <input required type="number" min="1" value={amount} onChange={(event) => setAmount(event.target.value)} className={inputClass} placeholder="12" />
        </Field>
        <Field label="Reason" hint="recorded on the movement">
          <input required minLength={2} value={reason} onChange={(event) => setReason(event.target.value)} className={inputClass} placeholder="Container delivery from the workshop" />
        </Field>
        <p className="text-[12px] text-muted">
          New balance: <span className="tabular-nums">{product.stock_quantity + delta}</span>
        </p>
        {error && <Alert>{error}</Alert>}
      </form>
    </Modal>
  )
}
