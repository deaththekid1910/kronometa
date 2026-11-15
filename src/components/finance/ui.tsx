'use client'

import React from 'react'

// Piezas pequeñas compartidas por la sección de Finanzas

export function Chip({ active, color, onClick, children, title }: {
  active: boolean; color: string; onClick: () => void; children: React.ReactNode; title?: string
}) {
  return (
    <button type="button" onClick={onClick} title={title} aria-pressed={active} style={{
      display: 'inline-flex', alignItems: 'center', gap: '6px',
      padding: '6px 11px', borderRadius: '999px', cursor: 'pointer', whiteSpace: 'nowrap',
      fontSize: '12px', fontWeight: active ? 600 : 500,
      background: active ? `${color}1f` : 'transparent',
      border: `1px solid ${active ? `${color}88` : 'var(--border)'}`,
      color: active ? color : 'var(--muted)',
      transition: 'all var(--transition)',
    }}>
      {children}
    </button>
  )
}

export function Segmented<T extends string>({ value, options, onChange, color }: {
  value: T; options: { id: T; label: React.ReactNode }[]; onChange: (v: T) => void; color: string
}) {
  return (
    <div role="radiogroup" style={{
      display: 'flex', gap: '4px', padding: '3px',
      background: '#1a1a2e', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)',
    }}>
      {options.map(o => {
        const active = o.id === value
        return (
          <button key={o.id} type="button" role="radio" aria-checked={active} onClick={() => onChange(o.id)} style={{
            flex: 1, padding: '7px 10px', borderRadius: '6px', cursor: 'pointer',
            fontSize: '12px', fontWeight: active ? 600 : 500, whiteSpace: 'nowrap',
            background: active ? `${color}22` : 'transparent',
            border: `1px solid ${active ? `${color}66` : 'transparent'}`,
            color: active ? color : 'var(--muted)',
          }}>
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function ErrorBox({ msg }: { msg: string }) {
  if (!msg) return null
  return (
    <div role="alert" style={{
      padding: '9px 12px', borderRadius: 'var(--radius-sm)', fontSize: '12px', lineHeight: 1.4,
      background: '#FF386015', border: '1px solid #FF386033', color: 'var(--red)',
    }}>
      {msg}
    </div>
  )
}

export function IconButton({ onClick, title, color = 'var(--muted)', children }: {
  onClick: () => void; title: string; color?: string; children: React.ReactNode
}) {
  return (
    <button type="button" onClick={onClick} title={title} aria-label={title} style={{
      width: '30px', height: '30px', borderRadius: '8px', flexShrink: 0, cursor: 'pointer',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'transparent', border: '1px solid var(--border)', color,
    }}>
      {children}
    </button>
  )
}

export const cardStyle = (isMobile: boolean): React.CSSProperties => ({
  background: 'var(--surface)', border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)', padding: isMobile ? '14px' : '18px', minWidth: 0,
})
