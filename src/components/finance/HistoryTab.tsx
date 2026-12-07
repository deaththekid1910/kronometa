'use client'

import { useMemo, useState } from 'react'
import type { BankAccount, BaseCurrency, FinanceCategory, FinanceTransaction, TxKind } from '@/types/finance'
import {
  EXPENSE_COLOR, INCOME_COLOR, FIN_ACCENT, RANGE_PRESETS, RangePreset, ValueOf, categoryLines, fmtCurrency, inRange, presetRange, sumLines,
} from '@/lib/finance'
import { ChevronDown, ChevronRight } from 'lucide-react'
import TransactionList from './TransactionList'
import { Chip, cardStyle } from './ui'

interface Props {
  txs: FinanceTransaction[]
  categories: FinanceCategory[]
  banks: BankAccount[]
  valueOf: ValueOf
  base: BaseCurrency
  isMobile: boolean
  onEdit: (t: FinanceTransaction) => void
  onDuplicate: (t: FinanceTransaction) => void
  onDelete: (t: FinanceTransaction) => void
}

// Historial por categoría: total del período y, al desplegar, todos sus movimientos
export default function HistoryTab({ txs, categories, banks, valueOf, base, isMobile, onEdit, onDuplicate, onDelete }: Props) {
  const [preset, setPreset] = useState<RangePreset>('all')
  const [open,   setOpen]   = useState<string | null>(null)

  const range = presetRange(preset)
  const inPeriod = useMemo(() => txs.filter(t => inRange(t, range.from, range.to)), [txs, range.from, range.to])

  const sections: { kind: TxKind; title: string; color: string }[] = [
    { kind: 'income', title: 'Ingresos', color: INCOME_COLOR },
    { kind: 'expense', title: 'Gastos', color: EXPENSE_COLOR },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <section style={{ ...cardStyle(isMobile), display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: '11px', color: 'var(--muted)', marginRight: '4px' }}>Período:</span>
        {RANGE_PRESETS.map(p => (
          <Chip key={p.id} active={preset === p.id} color={FIN_ACCENT} onClick={() => { setPreset(p.id); setOpen(null) }}>{p.label}</Chip>
        ))}
      </section>

      {sections.map(sec => {
        const lines = categoryLines(inPeriod, sec.kind, categories)
        const tot = sumLines(lines)
        return (
          <section key={sec.kind} style={{ ...cardStyle(isMobile), borderColor: `${sec.color}44`, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', alignItems: 'baseline' }}>
              <h3 style={{ margin: 0, fontSize: '13px', letterSpacing: '0.8px', textTransform: 'uppercase', color: sec.color }}>
                {sec.title} <span style={{ color: 'var(--muted)', fontWeight: 400 }}>· {tot.count} movimientos</span>
              </h3>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', fontWeight: 600, display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <span>{fmtCurrency(tot.ves, 'VES')}</span>
                <span style={{ color: 'var(--muted)' }}>{fmtCurrency(tot.usd, 'USD')}</span>
              </div>
            </div>
            {lines.length === 0 && <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted)' }}>No hay {sec.title.toLowerCase()} en este período.</p>}
            {lines.map(l => {
              const key = `${sec.kind}:${l.id}`
              const isOpen = open === key
              const pct = tot.usd > 0 ? Math.round((l.usd / tot.usd) * 100) : 0
              const items = isOpen ? inPeriod.filter(t => t.kind === sec.kind && (t.category_id && categories.some(c => c.id === t.category_id) ? t.category_id : 'none') === l.id) : []
              return (
                <div key={key} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: '#ffffff04' }}>
                  <button type="button" onClick={() => setOpen(isOpen ? null : key)} aria-expanded={isOpen} style={{
                    display: 'flex', alignItems: 'center', gap: '10px', width: '100%', padding: '9px 10px',
                    background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text)', textAlign: 'left',
                  }}>
                    {isOpen ? <ChevronDown size={14} color="var(--muted)" /> : <ChevronRight size={14} color="var(--muted)" />}
                    <div style={{
                      width: '32px', height: '32px', borderRadius: '9px', flexShrink: 0, fontSize: '16px',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: `${l.color}1f`, border: `1px solid ${l.color}55`,
                    }}>{l.icon}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '13px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.name}</div>
                      <div style={{ fontSize: '11px', color: 'var(--muted)' }}>{l.count} movimiento{l.count === 1 ? '' : 's'} · {pct}% del total</div>
                      <div style={{ height: '3px', borderRadius: '2px', background: '#ffffff10', marginTop: '4px', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: l.color }} />
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', flexShrink: 0 }}>
                      <div style={{ fontSize: '13px', fontWeight: 600, color: sec.color }}>{fmtCurrency(l.ves, 'VES')}</div>
                      <div style={{ fontSize: '11px', color: 'var(--muted)' }}>{fmtCurrency(l.usd, 'USD')}</div>
                    </div>
                  </button>
                  {isOpen && (
                    <div style={{ padding: '4px 10px 10px', borderTop: '1px solid var(--border)' }}>
                      <div style={{ height: '8px' }} />
                      <TransactionList txs={items} categories={categories} banks={banks} valueOf={valueOf} base={base} isMobile={isMobile}
                        onEdit={onEdit} onDuplicate={onDuplicate} onDelete={onDelete} />
                    </div>
                  )}
                </div>
              )
            })}
          </section>
        )
      })}
      <p style={{ margin: 0, fontSize: '11px', color: 'var(--muted)', lineHeight: 1.5 }}>
        Montos en Bs y en $ con la tasa congelada de cada movimiento: no cambian con la tasa del día. El % se calcula sobre el total en $.
      </p>
    </div>
  )
}
