import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowUpRight,
  LayoutDashboard,
  Mail,
  Menu,
  Package,
  ReceiptText,
  Settings2,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'

import { api, type Role } from '../lib/api'
import { useAuth } from '../lib/auth'
import { cx } from '../lib/cx'
import { dateFull, initials } from '../lib/format'

const links = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/orders', label: 'Orders', icon: ReceiptText },
  { to: '/approvals', label: 'Approvals', icon: ShieldCheck, roles: ['manager', 'admin'] as Role[] },
  { to: '/products', label: 'Inventory', icon: Package },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/notifications', label: 'Notifications', icon: Mail, roles: ['manager', 'admin'] as Role[] },
  { to: '/settings', label: 'Settings', icon: Settings2, roles: ['manager', 'admin'] as Role[] },
]

const roleLabel: Record<Role, string> = { admin: 'Administrator', manager: 'Manager', sales: 'Sales' }

function Wordmark() {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
        <path d="M4 19V9.5L12 4l8 5.5V19" />
        <path d="M9 19v-6h6v6" />
      </svg>
      <div className="leading-none">
        <p className="font-display text-[25px]">Northwind</p>
        <p className="mt-1 text-[9.5px] uppercase tracking-[0.19em] text-faint">Sales &amp; Inventory</p>
      </div>
    </div>
  )
}

function NavList({ pending, onNavigate }: { pending: number; onNavigate?: () => void }) {
  const { user } = useAuth()
  return (
    <nav className="mt-9 flex flex-1 flex-col gap-0.5">
      {links
        .filter((link) => !link.roles || (user && link.roles.includes(user.role)))
        .map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cx(
                'group flex h-10 items-center gap-3 rounded-[11px] px-3 text-[13.5px] transition-colors',
                isActive ? 'bg-surface text-fg shadow-soft' : 'text-muted hover:bg-surface-2/70 hover:text-fg',
              )
            }
          >
            {({ isActive }) => (
              <>
                <link.icon className={cx('size-[17px]', isActive ? 'text-accent' : 'text-faint group-hover:text-muted')} strokeWidth={1.7} />
                <span className="flex-1">{link.label}</span>
                {link.to === '/approvals' && pending > 0 && (
                  <span className="round grid min-w-5 place-items-center rounded-full bg-fg px-1.5 text-[10.5px] font-semibold tabular-nums text-bg">
                    {pending}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
    </nav>
  )
}

function Account() {
  const { user, signOut } = useAuth()
  if (!user) return null
  return (
    <div className="mt-6 flex items-center gap-3 border-t border-line pt-5">
      <div className="round grid size-9 shrink-0 place-items-center rounded-full bg-fg text-[12px] font-semibold text-bg">
        {initials(user.name)}
      </div>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-[13px] font-medium">{user.name}</p>
        <p className="truncate text-[11.5px] text-faint">{roleLabel[user.role]}</p>
      </div>
      <button
        type="button"
        onClick={signOut}
        title="Sign out"
        aria-label="Sign out"
        className="grid size-8 shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-surface-2 hover:text-fg"
      >
        <ArrowUpRight className="size-4" />
      </button>
    </div>
  )
}

export function Shell() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [pending, setPending] = useState(0)
  const location = useLocation()

  useEffect(() => setMenuOpen(false), [location.pathname])

  useEffect(() => {
    const controller = new AbortController()
    api.orders
      .list({ status: 'pending_approval', limit: 1 }, controller.signal)
      .then((page) => setPending(page.counts.pending_approval))
      .catch(() => undefined)
    return () => controller.abort()
  }, [location.pathname])

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[252px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line px-5 py-6 lg:flex">
        <Wordmark />
        <NavList pending={pending} />
        <Account />
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-bg/85 px-5 backdrop-blur-xl lg:hidden">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
            className="grid size-9 place-items-center rounded-control border border-line-strong"
          >
            <Menu className="size-4" />
          </button>
          <Wordmark />
        </header>

        <main className="mx-auto w-full max-w-[1200px] flex-1 px-5 py-8 sm:px-8 lg:py-11">
          <Outlet />
        </main>

        <footer className="mx-auto w-full max-w-[1200px] px-5 pb-8 text-[11.5px] text-faint sm:px-8">
          Northwind Home Goods · {dateFull(new Date().toISOString())}
        </footer>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            className="fixed inset-0 z-50 bg-fg/30 lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMenuOpen(false)}
          >
            <motion.div
              initial={{ x: -20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -20, opacity: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-y-2 left-2 flex w-[290px] flex-col rounded-dialog bg-bg p-5 shadow-drawer"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between">
                <Wordmark />
                <button type="button" aria-label="Close menu" onClick={() => setMenuOpen(false)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2">
                  <X className="size-4" />
                </button>
              </div>
              <NavList pending={pending} onNavigate={() => setMenuOpen(false)} />
              <Account />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
