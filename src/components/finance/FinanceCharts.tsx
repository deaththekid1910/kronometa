'use client'

import {
  ComposedChart, Bar, Line, Area, AreaChart, LineChart, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend, ReferenceLine,
} from 'recharts'
import type { BaseCurrency, RateSnapshot } from '@/types/finance'
import { EXPENSE_COLOR, INCOME_COLOR, FlowPoint, fmtCurrency, fmtRate } from '@/lib/finance'

const compact = (v: number) => new Intl.NumberFormat('es-VE', { notation: 'compact', maximumFractionDigits: 1 }).format(v)

interface TipRow { name: string; value: number; color: string }

function Tip({ active, payload, label, format }: {
  active?: boolean; label?: string; format: (v: number) => string
  payload?: { name: string; value: number; color?: string; stroke?: string; fill?: string }[]
}) {
  if (!active || !payload?.length) return null
  const rows: TipRow[] = payload.map(p => ({ name: p.name, value: p.value, color: p.color || p.stroke || p.fill || 'var(--text)' }))
  return (
    <div style={{ background: '#0f0f1a', border: '1px solid var(--border)', borderRadius: '10px', padding: '10px 14px' }}>
      <div style={{ fontSize: '11px', color: 'var(--muted)', marginBottom: '6px' }}>{label}</div>
      {rows.map(r => (
        <div key={r.name} style={{ display: 'flex', gap: '10px', justifyContent: 'space-between', fontSize: '12px', fontFamily: 'var(--font-mono)' }}>
          <span style={{ color: r.color }}>{r.name}</span>
          <span>{format(r.value)}</span>
        </div>
      ))}
    </div>
  )
}

const axis = { tick: { fill: 'var(--muted)', fontSize: 11 }, axisLine: false, tickLine: false } as const

// Barras de ingresos vs. gastos + línea de balance de cada período
export function FlowChart({ data, base, height = 240 }: { data: FlowPoint[]; base: BaseCurrency; height?: number }) {
  const fmt = (v: number) => fmtCurrency(v, base)
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#1F293744" vertical={false} />
        <XAxis dataKey="label" {...axis} minTickGap={12} />
        <YAxis {...axis} tickFormatter={compact} width={48} />
        <Tooltip content={<Tip format={fmt} />} cursor={{ fill: '#ffffff05' }} />
        <Legend wrapperStyle={{ fontSize: '11px' }} iconType="circle" iconSize={8} />
        <ReferenceLine y={0} stroke="#ffffff22" />
        <Bar name="Ingresos" dataKey="income" fill={INCOME_COLOR} fillOpacity={0.75} radius={[5, 5, 0, 0]} maxBarSize={28} />
        <Bar name="Gastos" dataKey="expense" fill={EXPENSE_COLOR} fillOpacity={0.75} radius={[5, 5, 0, 0]} maxBarSize={28} />
        <Line name="Balance" type="monotone" dataKey="balance" stroke="#00F5FF" strokeWidth={2} dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  )
}

// Balance acumulado durante el período
export function BalanceChart({ data, base }: { data: (FlowPoint & { total: number })[]; base: BaseCurrency }) {
  const last = data[data.length - 1]?.total ?? 0
  const color = last >= 0 ? INCOME_COLOR : EXPENSE_COLOR
  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
        <defs>
          <linearGradient id="finBalGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.35} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#1F293744" vertical={false} />
        <XAxis dataKey="label" {...axis} minTickGap={12} />
        <YAxis {...axis} tickFormatter={compact} width={48} />
        <Tooltip content={<Tip format={v => fmtCurrency(v, base)} />} />
        <ReferenceLine y={0} stroke="#ffffff22" />
        <Area name="Acumulado" type="monotone" dataKey="total" stroke={color} strokeWidth={2} fill="url(#finBalGrad)" />
      </AreaChart>
    </ResponsiveContainer>
  )
}

// Evolución de las tasas guardadas día a día
export function RateHistoryChart({ data }: { data: RateSnapshot[] }) {
  const rows = data.map(s => {
    const [y, m, d] = s.date.split('-').map(Number)
    return { ...s, label: new Date(y, m - 1, d).toLocaleDateString('es-VE', { day: 'numeric', month: 'short' }) }
  })
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={rows} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#1F293744" vertical={false} />
        <XAxis dataKey="label" {...axis} minTickGap={12} />
        <YAxis {...axis} tickFormatter={compact} width={48} domain={['auto', 'auto']} />
        <Tooltip content={<Tip format={v => `${fmtRate(v)} Bs`} />} />
        <Legend wrapperStyle={{ fontSize: '11px' }} iconType="circle" iconSize={8} />
        <Line name="BCV $" type="monotone" dataKey="bcv_usd" stroke="#00FF88" strokeWidth={2} dot={rows.length < 3} connectNulls />
        <Line name="BCV €" type="monotone" dataKey="bcv_eur" stroke="#4D7CFF" strokeWidth={2} dot={rows.length < 3} connectNulls />
        <Line name="Binance" type="monotone" dataKey="binance" stroke="#F0B90B" strokeWidth={2} dot={rows.length < 3} connectNulls />
      </LineChart>
    </ResponsiveContainer>
  )
}

// Barras horizontales de categorías (ranking)
export function CategoryBars({ items, base, color }: {
  items: { id: string; name: string; icon: string; color: string; value: number; pct: number; count: number }[]
  base: BaseCurrency; color: string
}) {
  const max = Math.max(...items.map(i => i.value), 1)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {items.map((c, i) => (
        <div key={c.id}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '12px', marginBottom: '4px' }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <span style={{ color: 'var(--muted)', fontFamily: 'var(--font-mono)', marginRight: '6px' }}>{i + 1}.</span>
              {c.icon} {c.name} <span style={{ color: 'var(--muted)' }}>· {c.count} mov.</span>
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', flexShrink: 0 }}>{fmtCurrency(c.value, base)} <span style={{ color: 'var(--muted)' }}>{c.pct}%</span></span>
          </div>
          <div style={{ height: '6px', background: 'var(--border)', borderRadius: '4px', overflow: 'hidden' }}>
            <div style={{ width: `${(c.value / max) * 100}%`, height: '100%', background: c.color || color, borderRadius: '4px', transition: 'width 0.6s ease' }} />
          </div>
        </div>
      ))}
    </div>
  )
}
