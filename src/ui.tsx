import { useEffect, type ReactNode } from 'react'
import type { Profile } from './types'

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])
  if (!open) return null
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="sheet-handle" />
        {title && <h2 className="sheet-title">{title}</h2>}
        {children}
      </div>
    </div>
  )
}

export function Progress({ value, color, height = 12 }: { value: number; color: string; height?: number }) {
  return (
    <div className="progress" style={{ height }}>
      <div className="progress-fill" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} />
    </div>
  )
}

export function Avatar({ p, size = 40 }: { p: Profile; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.55, background: `${p.color}33`, borderColor: p.color }}>
      {p.emoji}
    </span>
  )
}

export function StatusChip({ status }: { status: 'pending' | 'confirmed' | 'contested' }) {
  const map = {
    pending: ['⏳ aguardando', 'chip-pending'],
    confirmed: ['✓ confirmado', 'chip-ok'],
    contested: ['⚠️ contestado', 'chip-bad'],
  } as const
  const [label, cls] = map[status]
  return <span className={`chip ${cls}`}>{label}</span>
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}
