'use client'

import { useState } from 'react'
import type { Currency, FinanceSettings, RateSource, RatesPayload } from '@/types/finance'
import { CURRENCY_LIST, RATE_LABELS, defaultSourceFor, fmtCurrency, fmtRate, rateValue } from '@/lib/finance'
import { fieldInput } from '@/components/savings/Modal'
import { RefreshCw, AlertTriangle, Calculator, Pencil } from 'lucide-react'
import { cardStyle } from './ui'
import MoneyInput from './MoneyInput'

interface Props {
  rates: RatesPayload | null
  settings: FinanceSettings
  loading: boolean
  error: string
  isMobile: boolean
  onRefresh: () => void
  onEditCustom: () => void
}

const SOURCES: { id: RateSource; color: string; unit: string }[] = [
  { id: 'bcv_usd', color: '#00FF88', unit: 'Bs/$' },
  { id: 'bcv_eur', color: '#4D7CFF', unit: 'Bs/€' },
  { id: 'binance', color: '#F0B90B', unit: 'Bs/USDT' },
  { id: 'custom',  color: '#B026FF', unit: 'Bs/$' },
]

// Barra de tasas del día + calculadora rápida Bs ↔ $ ↔ €
export default function RatesBar({ rates, settings, loading, error, isMobile, onRefresh, onEditCustom }: Props) {
  const [showCalc, setShowCalc] = useState(false)
  const updated = rates ? new Date(rates.updated_at).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' }) : null

  return (
    <section style={cardStyle(isMobile)}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '12px', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '12px', letterSpacing: '0.8px', fontWeight: 600, textTransform: 'uppercase' }}>Tasas del día</h2>
          <p style={{ margin: '3px 0 0', fontSize: '11px', color: 'var(--muted)' }}>
            {updated ? `Actualizado a las ${updated} · se actualiza solo cada 10 min` : 'Consultando tasas…'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button type="button" onClick={() => setShowCalc(v => !v)} aria-pressed={showCalc} style={smallBtn(showCalc)}>
            <Calculator size={13} /> Calculadora
          </button>
          <button type="button" onClick={onRefresh} disabled={loading} style={smallBtn(false)} title="Actualizar ahora">
            <RefreshCw size={13} style={{ animation: loading ? 'spin 1s linear infinite' : undefined }} /> {isMobile ? '' : 'Actualizar'}
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))', gap: '8px' }}>
        {SOURCES.map(s => {
          const value = rateValue(s.id, rates, settings)
          const stale = s.id === 'binance' ? rates?.stale.binance : s.id !== 'custom' ? rates?.stale.bcv : false
          const label = s.id === 'custom' ? settings.custom_rate_label || RATE_LABELS.custom : RATE_LABELS[s.id]
          return (
            <div key={s.id} style={{
              padding: '10px 12px', borderRadius: 'var(--radius-md)', minWidth: 0,
              background: `${s.color}0d`, border: `1px solid ${s.color}33`,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '11px', color: s.color, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
                {stale && <span title="La fuente no respondió: es el último valor conocido"><AlertTriangle size={12} color="var(--amber)" /></span>}
                {s.id === 'custom' && (
                  <button type="button" onClick={onEditCustom} title="Editar tasa personalizada" aria-label="Editar tasa personalizada"
                    style={{ background: 'none', border: 'none', color: s.color, cursor: 'pointer', padding: 0, display: 'flex' }}>
                    <Pencil size={12} />
                  </button>
                )}
              </div>
              <div style={{ fontSize: isMobile ? '16px' : '19px', fontWeight: 700, fontFamily: 'var(--font-mono)', marginTop: '4px' }}>
                {value ? fmtRate(value) : s.id === 'custom' ? <span style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 500 }}>Sin definir</span> : '—'}
              </div>
              <div style={{ fontSize: '10px', color: 'var(--muted)', marginTop: '2px' }}>
                {s.id === 'binance' && rates?.binance.buy && rates.binance.sell
                  ? `Compra ${fmtRate(rates.binance.buy)} · Venta ${fmtRate(rates.binance.sell)}`
                  : s.unit}
              </div>
            </div>
          )
        })}
      </div>

      {rates && rates.bcv_usd && rates.binance.avg && (
        <p style={{ margin: '10px 0 0', fontSize: '11px', color: 'var(--muted)' }}>
          Brecha Binance vs. BCV: <strong style={{ color: 'var(--amber)' }}>{Math.round(((rates.binance.avg - rates.bcv_usd) / rates.bcv_usd) * 100)}%</strong>
          {rates.bcv_date && <> · Fecha valor BCV: {new Date(rates.bcv_date).toLocaleDateString('es-VE', { day: 'numeric', month: 'short' })}</>}
        </p>
      )}
      {error && <p style={{ margin: '8px 0 0', fontSize: '11px', color: 'var(--amber)' }}>{error}</p>}

      {showCalc && <Converter rates={rates} settings={settings} isMobile={isMobile} />}
    </section>
  )
}

function Converter({ rates, settings, isMobile }: { rates: RatesPayload | null; settings: FinanceSettings; isMobile: boolean }) {
  const [raw, setRaw]       = useState<number | null>(1)
  const [from, setFrom]     = useState<Currency>('USD')
  const [source, setSource] = useState<RateSource>(defaultSourceFor('USD', settings))
  const amount = raw || 0

  const usd = rateValue(source === 'bcv_eur' ? 'bcv_usd' : source, rates, settings)
  const eur = rateValue('bcv_eur', rates, settings)
  const rateFrom = from === 'VES' ? 1 : from === 'EUR' ? eur : usd
  const ves = rateFrom ? amount * rateFrom : null

  const results: { c: Currency; v: number | null }[] = [
    { c: 'VES', v: ves },
    { c: 'USD', v: ves != null && usd ? ves / usd : null },
    { c: 'EUR', v: ves != null && eur ? ves / eur : null },
  ]

  return (
    <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : '1.3fr 1fr 1fr', gap: '8px' }}>
        <div style={{ gridColumn: isMobile ? '1 / -1' : undefined }}>
          <MoneyInput value={raw} onChange={setRaw} ariaLabel="Monto a convertir" prefix={CURRENCY_LIST.find(c => c.id === from)?.symbol} />
        </div>
        <select value={from} onChange={e => { const c = e.target.value as Currency; setFrom(c); if (c !== 'VES') setSource(defaultSourceFor(c, settings)) }}
          aria-label="Moneda de origen" style={fieldInput}>
          {CURRENCY_LIST.filter(c => c.id !== 'USDT').map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <select value={source} onChange={e => setSource(e.target.value as RateSource)} aria-label="Tasa para el dólar" style={fieldInput}>
          {(['bcv_usd', 'binance', 'custom'] as RateSource[]).map(s => (
            <option key={s} value={s}>Dólar a {s === 'custom' ? settings.custom_rate_label : RATE_LABELS[s]}</option>
          ))}
        </select>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px', marginTop: '8px' }}>
        {results.filter(r => r.c !== from).concat(results.filter(r => r.c === from)).slice(0, 3).map(r => (
          <div key={r.c} style={{
            padding: '8px 10px', borderRadius: 'var(--radius-sm)', background: '#1a1a2e',
            border: '1px solid var(--border)', opacity: r.c === from ? 0.5 : 1, minWidth: 0,
          }}>
            <div style={{ fontSize: '10px', color: 'var(--muted)' }}>{CURRENCY_LIST.find(c => c.id === r.c)?.label}</div>
            <div style={{ fontSize: '13px', fontFamily: 'var(--font-mono)', fontWeight: 600, overflowWrap: 'anywhere' }}>
              {r.v != null ? fmtCurrency(r.v, r.c) : '—'}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

const smallBtn = (active: boolean): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 10px',
  borderRadius: 'var(--radius-sm)', cursor: 'pointer', fontSize: '12px',
  background: active ? '#ffffff10' : 'transparent', border: '1px solid var(--border)',
  color: active ? 'var(--text)' : 'var(--muted)',
})
