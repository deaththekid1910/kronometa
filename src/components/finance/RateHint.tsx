'use client'

import type { Currency, FinanceSettings, RateSource, RatesPayload } from '@/types/finance'
import { RATE_LABELS, convert, fmtCurrency, fmtRate } from '@/lib/finance'
import { ArrowRightLeft } from 'lucide-react'

interface Props {
  amount: number | null
  currency: Currency
  source: RateSource
  rates: RatesPayload | null
  settings: FinanceSettings
  color?: string
  fixed?: { rate: number; usd_rate: number }   // tasa congelada (al editar)
}

// Debajo de cada monto: su equivalente en Bs o en $ y la tasa usada
export default function RateHint({ amount, currency, source, rates, settings, color = 'var(--cyan)', fixed }: Props) {
  if (!amount || amount <= 0) {
    return <p style={hintStyle}>Escribe el monto para ver su equivalente {currency === 'VES' ? 'en $' : 'en Bs'}.</p>
  }
  let ves: number, usd: number, shownRate: number
  if (fixed) {
    ves = currency === 'VES' ? amount : amount * fixed.rate
    usd = currency === 'USD' || currency === 'USDT' ? amount : ves / fixed.usd_rate
    shownRate = currency === 'VES' ? fixed.usd_rate : fixed.rate
  } else {
    const c = convert(amount, currency, source, rates, settings)
    if (typeof c === 'string') return <p style={{ ...hintStyle, color: 'var(--amber)' }}>{c}</p>
    ves = c.amount_ves; usd = c.amount_usd; shownRate = currency === 'VES' ? c.usd_rate : c.rate
  }
  const label = source === 'custom' ? settings.custom_rate_label : RATE_LABELS[source]

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '6px',
      padding: '8px 10px', borderRadius: 'var(--radius-sm)', background: `${color}0d`, border: `1px solid ${color}33`,
      fontSize: '12px', fontFamily: 'var(--font-mono)',
    }}>
      <ArrowRightLeft size={13} color={color} />
      {currency !== 'VES' && <strong>{fmtCurrency(ves, 'VES')}</strong>}
      {currency !== 'USD' && currency !== 'USDT' && <strong>{fmtCurrency(usd, 'USD')}</strong>}
      <span style={{ color: 'var(--muted)', marginLeft: 'auto' }}>
        {fixed ? 'tasa congelada' : label} · {fmtRate(shownRate)} Bs
      </span>
    </div>
  )
}

const hintStyle: React.CSSProperties = { margin: '6px 0 0', fontSize: '11px', color: 'var(--muted)' }
