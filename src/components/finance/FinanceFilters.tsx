'use client'

import { useState } from 'react'
import type { Currency, FinanceCategory, FinanceFilters, PayMethod } from '@/types/finance'
import { CURRENCY_LIST, PAY_METHODS, RANGE_PRESETS, RangePreset, emptyFilters, presetRange, FIN_ACCENT, EXPENSE_COLOR, INCOME_COLOR } from '@/lib/finance'
import { fieldInput, fieldLabel } from '@/components/savings/Modal'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { Chip, cardStyle } from './ui'

interface Props {
  filters: FinanceFilters
  onChange: (f: FinanceFilters) => void
  categories: FinanceCategory[]
  isMobile: boolean
  baseSymbol: string
}

export default function FinanceFiltersBar({ filters: f, onChange, categories, isMobile, baseSymbol }: Props) {
  const [more, setMore] = useState(false)
  const set = (patch: Partial<FinanceFilters>) => onChange({ ...f, ...patch })

  const activePreset = RANGE_PRESETS.find(p => {
    const r = presetRange(p.id)
    return r.from === f.from && r.to === f.to
  })?.id
  const cats = categories.filter(c => f.kind === 'all' || c.kind === f.kind)
  const extra = (f.currency !== 'all' ? 1 : 0) + (f.method !== 'all' ? 1 : 0) + (f.min ? 1 : 0) + (f.max ? 1 : 0) + f.categories.length

  function toggleCat(id: string) {
    set({ categories: f.categories.includes(id) ? f.categories.filter(c => c !== id) : [...f.categories, id] })
  }

  return (
    <section style={{ ...cardStyle(isMobile), display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 200px' }}>
          <Search size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
          <input value={f.search} onChange={e => set({ search: e.target.value })} placeholder="Buscar por descripción…"
            aria-label="Buscar" style={{ ...fieldInput, paddingLeft: '32px', padding: '8px 12px 8px 32px', fontSize: '13px' }} />
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <Chip active={f.kind === 'all'} color={FIN_ACCENT} onClick={() => set({ kind: 'all', categories: [] })}>Todos</Chip>
          <Chip active={f.kind === 'expense'} color={EXPENSE_COLOR} onClick={() => set({ kind: 'expense', categories: [] })}>Gastos</Chip>
          <Chip active={f.kind === 'income'} color={INCOME_COLOR} onClick={() => set({ kind: 'income', categories: [] })}>Ingresos</Chip>
        </div>
        <Chip active={more} color={FIN_ACCENT} onClick={() => setMore(v => !v)}>
          <SlidersHorizontal size={13} /> Más filtros{extra > 0 ? ` (${extra})` : ''}
        </Chip>
        <button type="button" onClick={() => onChange(emptyFilters())} title="Quitar filtros" style={{
          display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'none', border: 'none',
          color: 'var(--muted)', fontSize: '12px', cursor: 'pointer',
        }}>
          <X size={13} /> Limpiar
        </button>
      </div>

      <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', scrollbarWidth: 'none', alignItems: 'center' }}>
        {RANGE_PRESETS.map(p => (
          <Chip key={p.id} active={activePreset === p.id} color={FIN_ACCENT} onClick={() => set(presetRange(p.id as RangePreset))}>{p.label}</Chip>
        ))}
        <input type="date" value={f.from} onChange={e => set({ from: e.target.value })} aria-label="Desde"
          style={{ ...fieldInput, width: 'auto', padding: '5px 8px', fontSize: '12px', colorScheme: 'dark' }} />
        <span style={{ color: 'var(--muted)', fontSize: '12px' }}>a</span>
        <input type="date" value={f.to} onChange={e => set({ to: e.target.value })} aria-label="Hasta"
          style={{ ...fieldInput, width: 'auto', padding: '5px 8px', fontSize: '12px', colorScheme: 'dark' }} />
      </div>

      {more && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
          <div>
            <span style={fieldLabel}>CATEGORÍAS</span>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {cats.map(c => (
                <Chip key={c.id} active={f.categories.includes(c.id)} color={c.color} onClick={() => toggleCat(c.id)}>
                  {c.icon} {c.name}
                </Chip>
              ))}
              <Chip active={f.categories.includes('none')} color="#64748B" onClick={() => toggleCat('none')}>❔ Sin categoría</Chip>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, minmax(0, 1fr))', gap: '8px' }}>
            <div>
              <label style={fieldLabel} htmlFor="ff-cur">MONEDA</label>
              <select id="ff-cur" value={f.currency} onChange={e => set({ currency: e.target.value as 'all' | Currency })} style={fieldInput}>
                <option value="all">Todas</option>
                {CURRENCY_LIST.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label style={fieldLabel} htmlFor="ff-met">MÉTODO</label>
              <select id="ff-met" value={f.method} onChange={e => set({ method: e.target.value as 'all' | PayMethod })} style={fieldInput}>
                <option value="all">Todos</option>
                {PAY_METHODS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </div>
            <div>
              <label style={fieldLabel} htmlFor="ff-min">MONTO MÍN. ({baseSymbol})</label>
              <input id="ff-min" value={f.min} onChange={e => set({ min: e.target.value })} inputMode="decimal" style={fieldInput} />
            </div>
            <div>
              <label style={fieldLabel} htmlFor="ff-max">MONTO MÁX. ({baseSymbol})</label>
              <input id="ff-max" value={f.max} onChange={e => set({ max: e.target.value })} inputMode="decimal" style={fieldInput} />
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
