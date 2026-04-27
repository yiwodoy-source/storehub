import React, { useEffect, useRef } from 'react'
import type { ToastType, Toast } from '../../hooks/useToast'

// ── Button ─────────────────────────────────────────────
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ghost' | 'success' | 'danger' | 'warn'
  size?:    'sm' | 'md' | 'icon'
  loading?: boolean
}

export function Button({ variant = 'ghost', size = 'md', loading, children, disabled, className = '', ...props }: ButtonProps) {
  const variantClass = {
    primary: 'btn-primary',
    ghost:   'btn-ghost',
    success: 'btn-success',
    danger:  'btn-danger',
    warn:    'btn-warn',
  }[variant]

  const sizeClass = {
    sm:   'btn-sm',
    md:   '',
    icon: 'btn-icon',
  }[size]

  return (
    <button
      className={`btn ${variantClass} ${sizeClass} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <i className="fas fa-spinner fa-spin text-xs" /> : children}
    </button>
  )
}

// ── Badge ──────────────────────────────────────────────
type BadgeVariant = 'pending' | 'approved' | 'issued' | 'rejected' | 'cancelled'
  | 'in' | 'out' | 'low' | 'ok' | 'admin' | 'employee' | 'active' | 'inactive'

export function Badge({ variant, children }: { variant: BadgeVariant; children: React.ReactNode }) {
  return <span className={`badge badge-${variant}`}>{children}</span>
}

export function statusBadge(status: string) {
  const map: Record<string, BadgeVariant> = {
    Pending: 'pending', Approved: 'approved', Issued: 'issued',
    Rejected: 'rejected', Cancelled: 'cancelled',
  }
  return <Badge variant={map[status] ?? 'pending'}>{status}</Badge>
}

// ── Modal ──────────────────────────────────────────────
interface ModalProps {
  open:     boolean
  onClose:  () => void
  title?:   string
  children: React.ReactNode
  maxWidth?: string
}

export function Modal({ open, onClose, title, children, maxWidth = '500px' }: ModalProps) {
  const overlayRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    if (open) document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      ref={overlayRef}
      className="modal-overlay show"
      onClick={e => { if (e.target === overlayRef.current) onClose() }}
      role="dialog"
      aria-modal="true"
    >
      <div className="modal-content" style={{ maxWidth }}>
        {title && (
          <h3 className="text-base font-bold text-txt mb-5" id="modalTitle">{title}</h3>
        )}
        {children}
      </div>
    </div>
  )
}

// ── Confirm dialog ─────────────────────────────────────
interface ConfirmProps {
  open:        boolean
  onClose:     () => void
  onConfirm:   () => void
  title:       string
  description?: string
  confirmLabel?: string
  confirmVariant?: 'danger' | 'primary' | 'success'
  loading?:    boolean
}

export function Confirm({ open, onClose, onConfirm, title, description, confirmLabel = 'Confirm', confirmVariant = 'danger', loading }: ConfirmProps) {
  return (
    <Modal open={open} onClose={onClose}>
      <div className="text-center">
        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4 ${confirmVariant === 'danger' ? 'bg-danger-light' : 'bg-success-light'}`}>
          <i className={`fas ${confirmVariant === 'danger' ? 'fa-trash text-danger' : 'fa-check text-success'} text-xl`} />
        </div>
        <h3 className="text-base font-bold text-txt mb-2" id="modalTitle">{title}</h3>
        {description && <p className="text-sm text-txt-muted mb-5">{description}</p>}
        <div className="flex justify-center gap-2 mt-4">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant={confirmVariant} loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </Modal>
  )
}

// ── Toast container ────────────────────────────────────
export function ToastContainer({ toasts, onRemove }: { toasts: Toast[]; onRemove: (id: string) => void }) {
  const icons: Record<ToastType, string> = {
    success: 'fa-check-circle',
    error:   'fa-exclamation-circle',
    info:    'fa-info-circle',
    conflict:'fa-exclamation-triangle',
  }
  return (
    <div className="toast-container" aria-live="polite">
      {toasts.map(t => (
        <div key={t.id} className={`toast toast-${t.type}`} onClick={() => onRemove(t.id)}>
          <i className={`fas ${icons[t.type]}`} />
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  )
}

// ── Empty state ────────────────────────────────────────
export function EmptyState({ icon, message, action }: { icon: string; message: string; action?: React.ReactNode }) {
  return (
    <div className="empty-state">
      <i className={`fas ${icon}`} />
      <p className="text-sm mt-2">{message}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

// ── Spinner ────────────────────────────────────────────
export function Spinner({ className = '' }: { className?: string }) {
  return <i className={`fas fa-spinner fa-spin ${className}`} />
}

// ── Form field wrapper ─────────────────────────────────
export function Field({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: React.ReactNode; hint?: string }) {
  return (
    <div>
      <label className="text-xs font-semibold text-txt-muted mb-1.5 block" htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && <p className="text-[10px] text-txt-faint mt-1">{hint}</p>}
    </div>
  )
}
