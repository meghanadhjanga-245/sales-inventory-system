import type { OrderStatus } from './api'

export const money = (value: number): string =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(value)

export const compactMoney = (value: number): string =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: value >= 10_000 ? 'compact' : 'standard',
    maximumFractionDigits: value >= 10_000 ? 1 : 0,
  }).format(value)

export const quantity = (value: number): string => new Intl.NumberFormat('en-US').format(value)

/** The API serialises naive UTC timestamps, so pin them to UTC before parsing. */
function toDate(iso: string): Date {
  if (/[zZ]|[+-]\d{2}:\d{2}$/.test(iso)) return new Date(iso)
  return new Date(`${iso}Z`)
}

export const dateShort = (iso: string): string =>
  new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(toDate(iso))

export const dateFull = (iso: string): string =>
  new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(toDate(iso))

export const dateTime = (iso: string): string =>
  new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(toDate(iso))

export const relativeDays = (iso: string): string => {
  const days = Math.round((Date.now() - toDate(iso).getTime()) / 86_400_000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  return dateShort(iso)
}

export const statusLabel: Record<OrderStatus, string> = {
  pending_approval: 'Awaiting approval',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
}

export const statusTone: Record<OrderStatus, 'amber' | 'green' | 'red' | 'grey'> = {
  pending_approval: 'amber',
  confirmed: 'green',
  rejected: 'red',
  cancelled: 'grey',
}

export const stockTone = (stock: number, reorder: number): 'green' | 'amber' | 'red' => {
  if (stock === 0) return 'red'
  if (stock <= reorder) return 'amber'
  return 'green'
}

export const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('')
