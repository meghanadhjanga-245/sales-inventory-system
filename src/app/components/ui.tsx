import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, Loader2, X } from 'lucide-react'
import { useEffect, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { Link } from 'react-router'

import { cx } from '../lib/cx'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md'

const base =
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap font-medium transition-[background-color,color,transform,border-color] duration-200 active:scale-[0.985] disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0'
const variants: Record<Variant, string> = {
  primary: 'bg-fg text-bg hover:bg-[#33302b]',
  secondary: 'border border-line-strong bg-surface text-fg hover:border-fg',
  ghost: 'text-muted hover:bg-surface-2 hover:text-fg',
  danger: 'bg-accent text-white hover:bg-[#9d4830]',
}
const sizes: Record<Size, string> = {
  sm: 'h-9 rounded-[11px] px-3.5 text-[13.5px]',
  md: 'h-11 rounded-control px-5 text-[14.5px]',
}

type ButtonProps = {
  variant?: Variant
  size?: Size
  className?: string
  children: ReactNode
  loading?: boolean
}

export function Button({ variant = 'primary', size = 'md', className, children, loading, ...rest }: ButtonProps & ComponentPropsWithoutRef<'button'>) {
  return (
    <button className={cx(base, variants[variant], sizes[size], className)} disabled={loading || rest.disabled} {...rest}>
      {loading ? <Loader2 className="animate-spin" /> : children}
    </button>
  )
}

export function ButtonLink({
  variant = 'primary',
  size = 'md',
  className,
  children,
  to,
  ...rest
}: ButtonProps & { to: string } & Omit<ComponentPropsWithoutRef<typeof Link>, 'to'>) {
  return (
    <Link to={to} className={cx(base, variants[variant], sizes[size], className)} {...rest}>
      {children}
    </Link>
  )
}

export const inputClass =
  'h-11 w-full min-w-0 rounded-control border border-line-strong bg-surface px-3.5 text-[14.5px] text-fg placeholder:text-faint transition-colors focus:border-fg focus:outline-none disabled:opacity-60'

export const selectClass = `${inputClass} cursor-pointer appearance-none bg-[length:16px] bg-[right_12px_center] bg-no-repeat pr-9`

export const textareaClass =
  'w-full min-w-0 rounded-control border border-line-strong bg-surface px-3.5 py-3 text-[14.5px] text-fg placeholder:text-faint transition-colors focus:border-fg focus:outline-none'

export function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="text-[12.5px] font-medium tracking-[0.01em] text-muted">{label}</span>
        {hint && <span className="text-[11.5px] text-faint">{hint}</span>}
      </span>
      {children}
      {error && <span className="mt-1.5 block text-[12px] text-accent">{error}</span>}
    </label>
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('rounded-card border border-line bg-surface', className)}>{children}</div>
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
      <div>
        {eyebrow && <p className="mb-2 text-[12px] uppercase tracking-[0.16em] text-faint">{eyebrow}</p>}
        <h1 className="font-display text-[38px] leading-[1.02] sm:text-[46px]">{title}</h1>
        {description && <p className="mt-2 max-w-[52ch] text-[14px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

const tones = {
  amber: 'bg-[#f7e9d2] text-[#8a5c14]',
  green: 'bg-[#e2ece0] text-[#3d6446]',
  red: 'bg-[#f6e1db] text-[#9c3f2c]',
  grey: 'bg-surface-2 text-muted',
} as const

const dots = {
  amber: 'bg-[#b98221]',
  green: 'bg-[#4c7a55]',
  red: 'bg-[#b4503a]',
  grey: 'bg-faint',
} as const

export function Pill({ tone = 'grey', children, dot = true }: { tone?: keyof typeof tones; children: ReactNode; dot?: boolean }) {
  return (
    <span className={cx('round inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] font-medium', tones[tone])}>
      {dot && <span className={cx('round size-1.5 rounded-full', dots[tone])} />}
      {children}
    </span>
  )
}

export function Alert({ tone = 'red', children, onDismiss }: { tone?: 'red' | 'amber' | 'green'; children: ReactNode; onDismiss?: () => void }) {
  const styles = {
    red: 'border-[#eccbc2] bg-[#fbeeea] text-[#8f3a28]',
    amber: 'border-[#ecdcc0] bg-[#fbf3e4] text-[#7d5716]',
    green: 'border-[#cfe0cb] bg-[#eef4ec] text-[#3b6144]',
  } as const
  return (
    <div className={cx('flex items-start gap-2.5 rounded-control border px-3.5 py-2.5 text-[13px]', styles[tone])}>
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
      {onDismiss && (
        <button type="button" aria-label="Dismiss" onClick={onDismiss} className="opacity-60 transition-opacity hover:opacity-100">
          <X className="size-4" />
        </button>
      )}
    </div>
  )
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      {icon && <div className="mb-4 grid size-11 place-items-center rounded-control bg-surface-2 text-muted">{icon}</div>}
      <p className="font-display text-[24px]">{title}</p>
      {description && <p className="mt-1.5 max-w-[36ch] text-[13.5px] text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-20 text-[13px] text-muted">
      <Loader2 className="size-4 animate-spin" />
      {label}
    </div>
  )
}

export function Modal({ open, onClose, title, description, children, footer, width = 520 }: { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; footer?: ReactNode; width?: number }) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-fg/25 p-3 backdrop-blur-[2px] sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 16, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.99 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            style={{ maxWidth: width }}
            className="w-full overflow-hidden rounded-dialog border border-line bg-bg shadow-drawer"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-6 border-b border-line px-6 py-5">
              <div>
                <h2 className="font-display text-[27px] leading-tight">{title}</h2>
                {description && <p className="mt-1 text-[13px] text-muted">{description}</p>}
              </div>
              <button type="button" aria-label="Close" onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-fg">
                <X className="size-4" />
              </button>
            </div>
            <div className="max-h-[65vh] overflow-y-auto px-6 py-5">{children}</div>
            {footer && <div className="flex items-center justify-end gap-2 border-t border-line bg-surface/60 px-6 py-4">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function SuccessTick({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[#3d6446]">
      <Check className="size-3.5" />
      {children}
    </span>
  )
}
