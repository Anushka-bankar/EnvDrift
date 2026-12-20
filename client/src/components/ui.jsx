import { useEffect, useId } from 'react'
import { Loader2, X, Inbox } from 'lucide-react'
import { severityStyle, statusMeta } from '../utils/format'

export const cx = (...a) => a.filter(Boolean).join(' ')

const btn = {
  primary: 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm disabled:bg-indigo-300',
  secondary: 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 disabled:text-slate-400',
  ghost: 'text-slate-600 hover:bg-slate-100',
  danger: 'bg-red-600 text-white hover:bg-red-700 disabled:bg-red-300',
}
export function Button({ variant = 'primary', loading, className, children, disabled, size = 'md', ...rest }) {
  return (
    <button
      disabled={disabled || loading}
      className={cx('inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed', size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-sm', btn[variant], className)}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
}

export function Field({ label, error, hint, children, id }) {
  return (
    <div>
      {label && <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">{label}</label>}
      {children}
      {hint && !error && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      {error && <p className="mt-1 text-xs font-medium text-red-600" role="alert">{error}</p>}
    </div>
  )
}
const inputCls = (error) => cx('block w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200', error ? 'border-red-400' : 'border-slate-300')

export function Input({ label, error, hint, className, ...rest }) {
  const id = useId()
  return <Field label={label} error={error} hint={hint} id={id}><input id={id} aria-invalid={!!error} className={cx(inputCls(error), className)} {...rest} /></Field>
}
export function Textarea({ label, error, hint, className, ...rest }) {
  const id = useId()
  return <Field label={label} error={error} hint={hint} id={id}><textarea id={id} aria-invalid={!!error} className={cx(inputCls(error), className)} {...rest} /></Field>
}
export function Select({ label, error, hint, children, className, ...rest }) {
  const id = useId()
  return <Field label={label} error={error} hint={hint} id={id}><select id={id} className={cx(inputCls(error), className)} {...rest}>{children}</select></Field>
}

export const Card = ({ className, children, ...rest }) => (
  <div className={cx('rounded-xl border border-slate-200 bg-white', className)} {...rest}>{children}</div>
)

export function SeverityBadge({ severity }) {
  return <span className={cx('inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium capitalize ring-1 ring-inset', severityStyle[severity])}>{severity}</span>
}
export function StatusPill({ status }) {
  const m = statusMeta[status]
  if (!m) return null
  return <span className={cx('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset', m.cls)}>{m.label}</span>
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500" role="status">
      <Loader2 className="h-5 w-5 animate-spin text-indigo-600" aria-hidden /> {label}
    </div>
  )
}
export const Skeleton = ({ className }) => <div className={cx('animate-pulse rounded-lg bg-slate-200/70', className)} />

export function ErrorState({ message, onRetry }) {
  return (
    <Card className="border-red-200 bg-red-50 p-6 text-center" role="alert">
      <p className="text-sm font-medium text-red-700">{message}</p>
      {onRetry && <Button variant="secondary" className="mt-3" onClick={onRetry}>Try again</Button>}
    </Card>
  )
}

export function EmptyState({ icon: Icon = Inbox, title, children, action }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
      <div className="mb-3 rounded-full bg-indigo-50 p-3 text-indigo-600"><Icon className="h-6 w-6" aria-hidden /></div>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      {children && <p className="mt-1 max-w-md text-sm text-slate-500">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Modal({ open, onClose, title, children, footer }) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-lg rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded p-1 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Delete', loading, onConfirm, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title={title}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" loading={loading} onClick={onConfirm}>{confirmLabel}</Button></>}>
      <p className="text-sm text-slate-600">{message}</p>
    </Modal>
  )
}

export function ScoreRing({ value, status, size = 120 }) {
  const r = 46, c = 2 * Math.PI * r
  const color = statusMeta[status]?.color || '#6366f1'
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Readiness score ${value} out of 100`}>
      <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
        <circle cx="55" cy="55" r={r} fill="none" stroke="#e2e8f0" strokeWidth="9" />
        <circle cx="55" cy="55" r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} />
      </svg>
      <div className="absolute inset-0 grid place-items-center"><span className="text-3xl font-semibold tabular-nums">{value}</span></div>
    </div>
  )
}

export const Mono = ({ children }) => <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.8rem] text-slate-800">{children}</code>
