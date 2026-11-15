'use client'

import { useRef } from 'react'
import { fieldInput } from '@/components/savings/Modal'

const MAX_DIGITS = 14
const fmt = new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// Número → "1.234,56"
export const formatBank = (n: number | null) => (n == null ? '' : fmt.format(n))

interface Props {
  value: number | null                 // monto en unidades (12.34), null = vacío
  onChange: (v: number | null) => void
  prefix?: string                      // "Bs." / "$"
  id?: string
  autoFocus?: boolean
  big?: boolean
  placeholder?: string
  ariaLabel?: string
  style?: React.CSSProperties
}

// Campo de monto estilo banco: los dígitos entran por la derecha
// (1 → 0,01 · 12 → 0,12 · 1234 → 12,34) y se ponen solos los puntos de miles
// y la coma decimal. Borrar quita el último dígito.
export default function MoneyInput({ value, onChange, prefix, id, autoFocus, big, placeholder = '0,00', ariaLabel, style }: Props) {
  const ref = useRef<HTMLInputElement>(null)
  const cents = value == null ? '' : String(Math.round(value * 100))

  function setDigits(d: string) {
    const clean = d.replace(/^0+/, '').slice(0, MAX_DIGITS)
    onChange(clean ? Number(clean) / 100 : null)
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const typed = e.target.value.replace(/\D/g, '')
    const shown = formatBank(value)
    const shownDigits = shown.replace(/\D/g, '')
    if (!typed) { onChange(null); return }
    // El texto se acortó (borrado en móvil, aunque fuera un punto o la coma): se quita el último dígito
    if (e.target.value.length < shown.length && typed.length <= shownDigits.length) {
      setDigits(shownDigits.slice(0, -1))
      return
    }
    setDigits(typed)
  }

  // El cursor siempre al final, como en las apps de banco
  const toEnd = () => requestAnimationFrame(() => {
    const el = ref.current
    if (el) el.setSelectionRange(el.value.length, el.value.length)
  })

  return (
    <div style={{ position: 'relative' }}>
      {prefix && (
        <span style={{
          position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)',
          color: 'var(--muted)', fontSize: big ? '14px' : '12px', fontFamily: 'var(--font-mono)', pointerEvents: 'none',
        }}>{prefix}</span>
      )}
      <input
        ref={ref} id={id} autoFocus={autoFocus} inputMode="numeric" autoComplete="off"
        aria-label={ariaLabel} placeholder={placeholder}
        value={value == null ? '' : formatBank(value)}
        onChange={handleChange} onFocus={toEnd} onClick={toEnd}
        onKeyDown={e => { if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); setDigits(cents.slice(0, -1)) } }}
        style={{
          ...fieldInput, textAlign: 'right', fontFamily: 'var(--font-mono)',
          fontSize: big ? '20px' : '14px', fontWeight: big ? 700 : 500,
          paddingLeft: prefix ? (big ? '48px' : '40px') : '14px',
          ...style,
        }}
      />
    </div>
  )
}
