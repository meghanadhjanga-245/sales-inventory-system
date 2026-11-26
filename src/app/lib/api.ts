/**
 * Typed client for the FastAPI backend.
 *
 * The token lives in localStorage and is attached as a bearer header. A 401
 * clears the session and broadcasts `auth:expired` so the router can redirect.
 */

const BASE = (import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '')
const TOKEN_KEY = 'northwind.token'

export type Role = 'admin' | 'manager' | 'sales'
export type OrderStatus = 'pending_approval' | 'confirmed' | 'rejected' | 'cancelled'

export interface User {
  id: number
  name: string
  email: string
  role: Role
}

export interface Product {
  id: number
  sku: string
  name: string
  category: string
  unit_price: number
  cost_price: number
  stock_quantity: number
  reorder_level: number
  image_url: string | null
  is_active: boolean
}

export interface ProductPage {
  items: Product[]
  total: number
  categories: string[]
}

export interface Customer {
  id: number
  name: string
  email: string
  phone: string | null
  company: string | null
  city: string | null
  notes: string | null
  is_active: boolean
  created_at: string
}

export interface OrderItem {
  id: number
  product_id: number
  sku: string
  name: string
  quantity: number
  unit_price: number
  line_total: number
}

export interface Order {
  id: number
  reference: string
  status: OrderStatus
  customer: { id: number; name: string; email: string; company: string | null }
  created_by: { id: number; name: string; email: string }
  approved_by: { id: number; name: string; email: string } | null
  items: OrderItem[]
  subtotal: number
  total: number
  requires_approval: boolean
  approval_threshold: number
  decision_note: string | null
  approved_at: string | null
  confirmed_at: string | null
  created_at: string
}

export interface OrderPage {
  items: Order[]
  total: number
  counts: Record<OrderStatus, number>
}

export interface TrendPoint {
  date: string
  revenue: number
  orders: number
}

export interface DashboardSummary {
  revenue: number
  revenue_30d: number
  confirmed_orders: number
  pending_approvals: number
  total_orders: number
  low_stock_count: number
  inventory_value: number
  status_counts: Record<OrderStatus, number>
  revenue_trend: TrendPoint[]
  top_products: { product_id: number; name: string; quantity: number; revenue: number }[]
  recent_orders: Order[]
  low_stock: Product[]
}

export interface AppSettings {
  company_name: string
  approval_threshold: number
  manager_email: string
  updated_at: string
}

export interface EmailLog {
  id: number
  order_id: number | null
  to_email: string
  subject: string
  body: string
  category: string
  status: 'sent' | 'simulated' | 'failed'
  error: string | null
  created_at: string
}

export interface StockIssue {
  product_id: number
  sku: string
  name: string
  requested: number
  available: number
}

export class ApiError extends Error {
  status: number
  details: StockIssue[]

  constructor(message: string, status: number, details: StockIssue[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

type Options = { method?: string; body?: unknown; signal?: AbortSignal }

async function request<T>(path: string, { method = 'GET', body, signal }: Options = {}): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' })
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (body !== undefined) headers.set('Content-Type', 'application/json')

  let response: Response
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError('Cannot reach the API. Start it with `uvicorn app.main:app --port 8000` in backend/.', 0)
  }

  if (response.status === 401) {
    setToken(null)
    window.dispatchEvent(new Event('auth:expired'))
  }

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { detail?: unknown; details?: StockIssue[] } | null
    const detail = payload?.detail
    const message =
      typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? (detail[0]?.msg ?? 'The request was rejected.')
          : `Request failed (${response.status}).`
    throw new ApiError(message, response.status, payload?.details ?? [])
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

const query = (params: Record<string, string | number | boolean | undefined>) => {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '' && value !== false) search.set(key, String(value))
  }
  const suffix = search.toString()
  return suffix ? `?${suffix}` : ''
}

export const api = {
  async login(email: string, password: string) {
    return request<{ access_token: string; expires_in: number; user: User }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    })
  },
  me: (signal?: AbortSignal) => request<User>('/api/auth/me', { signal }),

  dashboard: (signal?: AbortSignal) => request<DashboardSummary>('/api/dashboard/summary', { signal }),

  products: {
    list: (params: { q?: string; category?: string; low_stock?: boolean } = {}, signal?: AbortSignal) =>
      request<ProductPage>(`/api/products${query(params)}`, { signal }),
    create: (body: Record<string, unknown>) => request<Product>('/api/products', { method: 'POST', body }),
    update: (id: number, body: Record<string, unknown>) => request<Product>(`/api/products/${id}`, { method: 'PATCH', body }),
    adjust: (id: number, body: { quantity: number; reason: string }) =>
      request<Product>(`/api/products/${id}/adjustments`, { method: 'POST', body }),
  },

  customers: {
    list: (params: { q?: string } = {}, signal?: AbortSignal) =>
      request<{ items: Customer[]; total: number }>(`/api/customers${query(params)}`, { signal }),
    create: (body: Record<string, unknown>) => request<Customer>('/api/customers', { method: 'POST', body }),
    update: (id: number, body: Record<string, unknown>) => request<Customer>(`/api/customers/${id}`, { method: 'PATCH', body }),
  },

  orders: {
    list: (params: { status?: OrderStatus | ''; q?: string; limit?: number } = {}, signal?: AbortSignal) =>
      request<OrderPage>(`/api/orders${query(params)}`, { signal }),
    get: (id: number, signal?: AbortSignal) => request<Order>(`/api/orders/${id}`, { signal }),
    create: (body: { customer_id: number; items: { product_id: number; quantity: number }[]; note?: string | null }) =>
      request<Order>('/api/orders', { method: 'POST', body }),
    approve: (id: number, note?: string) => request<Order>(`/api/orders/${id}/approve`, { method: 'POST', body: { note: note || null } }),
    reject: (id: number, reason: string) => request<Order>(`/api/orders/${id}/reject`, { method: 'POST', body: { reason } }),
    cancel: (id: number, note?: string) => request<Order>(`/api/orders/${id}/cancel`, { method: 'POST', body: { note: note || null } }),
  },

  settings: {
    get: (signal?: AbortSignal) => request<AppSettings>('/api/settings', { signal }),
    update: (body: { company_name?: string; approval_threshold?: number; manager_email?: string }) =>
      request<AppSettings>('/api/settings', { method: 'PATCH', body }),
  },

  notifications: (signal?: AbortSignal) => request<EmailLog[]>('/api/notifications', { signal }),
}
