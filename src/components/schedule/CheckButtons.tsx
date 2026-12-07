'use client'

import { Check, X } from 'lucide-react'
import type { CheckState } from '@/lib/scheduleChecks'

const YES = '#00FF88'
const NO  = '#FF3860'

// «¿Lo cumpliste?» con botones Sí / No. Tocar la respuesta marcada la quita.
export default function CheckButtons({ state, onAnswer, compact, label = '¿Lo cumpliste?' }: {
  state: CheckState
  onAnswer: (done: boolean | null) => void
  compact?: boolean
  label?: string
}) {
  const btn = (done: boolean) => {
    const on = state === (done ? 'yes' : 'no')
    const color = done ? YES : NO
    return (
      <button type="button" aria-pressed={on} onClick={() => onAnswer(on ? null : done)}
        title={on ? 'Quitar respuesta' : done ? 'Sí, lo cumplí' : 'No lo cumplí'}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer',
          padding: compact ? '4px 10px' : '6px 14px', borderRadius: '999px',
          fontSize: '12px', fontWeight: on ? 700 : 500,
          color: on ? '#0A0E1A' : color,
          background: on ? color : `${color}10`,
          border: `1px solid ${on ? color : color + '55'}`,
          transition: 'all var(--transition)',
        }}>
        {done ? <Check size={13} /> : <X size={13} />}{done ? 'Sí' : 'No'}
      </button>
    )
  }
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap',
      padding: compact ? 0 : '0 16px 12px',
    }}>
      {label && <span style={{ fontSize: '12px', color: 'var(--muted)', marginRight: 'auto' }}>{label}</span>}
      {btn(true)}
      {btn(false)}
    </div>
  )
}
