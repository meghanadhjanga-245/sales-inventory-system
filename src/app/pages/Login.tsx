import { ArrowRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'

import { Alert, Button, inputClass } from '../components/ui'
import { ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'

const demoAccounts = [
  { label: 'Manager', email: 'manager@northwind.com', password: 'manager123' },
  { label: 'Sales', email: 'sales@northwind.com', password: 'sales123' },
  { label: 'Admin', email: 'admin@northwind.com', password: 'admin123' },
]

export function Login() {
  const { status, signIn } = useAuth()
  const location = useLocation()
  const [email, setEmail] = useState('manager@northwind.com')
  const [password, setPassword] = useState('manager123')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (status === 'signed-in') return <Navigate to="/" replace />

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await signIn(email.trim(), password)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not sign in. Try again.')
      setSubmitting(false)
    }
  }

  const from = (location.state as { from?: string } | null)?.from

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.02fr_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#201d19] p-12 text-[#f6f1ea] lg:flex">
        <img src="/images/lookbook.jpg" alt="" className="absolute inset-0 size-full object-cover opacity-[0.32]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1c1a17] via-[#1c1a17]/70 to-transparent" />
        <div className="relative">
          <div className="flex items-center gap-2.5">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
              <path d="M4 19V9.5L12 4l8 5.5V19" />
              <path d="M9 19v-6h6v6" />
            </svg>
            <span className="font-display text-[26px] leading-none">Northwind</span>
          </div>
        </div>
        <div className="relative max-w-[34ch]">
          <h1 className="font-display text-[54px] leading-[0.98]">Sell well. Stock smart.</h1>
          <p className="mt-5 text-[14px] leading-relaxed text-[#d9d0c3]">
            Wholesale orders, live inventory and a manager approval trail — in one quiet workspace built for the
            people who keep the shelves full.
          </p>
        </div>
        <div className="relative flex flex-wrap gap-x-8 gap-y-3 text-[11.5px] uppercase tracking-[0.16em] text-[#b9ad9c]">
          <span>Orders</span>
          <span>Inventory</span>
          <span>Approvals</span>
          <span>Notifications</span>
        </div>
      </aside>

      <main className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-[404px]">
          <div className="mb-9 lg:hidden">
            <span className="font-display text-[30px]">Northwind</span>
            <p className="mt-1 text-[10px] uppercase tracking-[0.19em] text-faint">Sales &amp; Inventory</p>
          </div>

          <p className="mb-2 text-[12px] uppercase tracking-[0.16em] text-faint">Welcome back</p>
          <h2 className="font-display text-[40px] leading-none">Sign in</h2>
          <p className="mt-2 text-[13.5px] text-muted">Use a demo account below, or your own credentials.</p>

          <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-4">
            <label className="block">
              <span className="mb-1.5 block text-[12.5px] font-medium text-muted">Work email</span>
              <input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={inputClass}
                placeholder="you@northwind.com"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[12.5px] font-medium text-muted">Password</span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={inputClass}
                placeholder="••••••••"
              />
            </label>

            {error && <Alert>{error}</Alert>}

            <Button type="submit" loading={submitting} className="mt-1 w-full">
              Sign in
              {!submitting && <ArrowRight />}
            </Button>
          </form>

          <div className="mt-8 rounded-control border border-line bg-surface/60 p-4">
            <p className="mb-3 text-[11.5px] uppercase tracking-[0.14em] text-faint">Demo accounts</p>
            <div className="flex flex-col gap-1.5">
              {demoAccounts.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  onClick={() => {
                    setEmail(account.email)
                    setPassword(account.password)
                    setError(null)
                  }}
                  className="flex items-center justify-between gap-3 rounded-[9px] px-2 py-1.5 text-left text-[12.5px] transition-colors hover:bg-surface-2"
                >
                  <span className="font-medium">{account.label}</span>
                  <span className="truncate text-muted">{account.email}</span>
                </button>
              ))}
            </div>
          </div>

          {from && <p className="mt-6 text-center text-[12px] text-faint">Sign in to continue to {from}</p>}
        </div>
      </main>
    </div>
  )
}
