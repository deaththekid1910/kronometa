'use client'

import { useState } from 'react'
import type { BankAccount, BaseCurrency, FinanceCategory, FinanceTransaction } from '@/types/finance'
import { EXPENSE_COLOR, INCOME_COLOR, PAY_METHODS, RATE_LABELS, ValueOf, fmtCurrency, fmtRate, methodLabel } from '@/lib/finance'
import { localDateKey, daysAgoKey } from '@/lib/dates'
import { Pencil, Trash2, Copy, PiggyBank } from 'lucide-react'
import { IconButton } from './ui'

interface Props {
  txs: FinanceTransaction[]
  categories: FinanceCategory[]
  banks?: BankAccount[]
  valueOf: ValueOf
  base: BaseCurrency
  isMobile: boolean
  limit?: number
  onEdit?: (t: FinanceTransaction) => void
  onDuplicate?: (t: FinanceTransaction) => void
  onDelete?: (t: FinanceTransaction) => void
}

function dayLabel(date: string) {
  if (date === localDateKey()) return 'Hoy'
  if (date === daysAgoKey(1)) return 'Ayer'
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('es-VE', { weekday: 'long', day: 'numeric', month: 'long', year: y !== new Date().getFullYear() ? 'numeric' : undefined })
}

// Movimientos agrupados por día, con el neto de cada día
export default function TransactionList({ txs, categories, banks = [], valueOf, base, isMobile, limit, onEdit, onDuplicate, onDelete }: Props) {
  const [shown, setShown] = useState(limit ?? 60)
  const [confirm, setConfirm] = useState<string | null>(null)
  const catMap = new Map(categories.map(c => [c.id, c]))
  const bankMap = new Map(banks.map(b => [b.id, b]))
  const visible = txs.slice(0, shown)

  const groups: { date: string; items: FinanceTransaction[]; net: number }[] = []
  for (const t of visible) {
    let g = groups[groups.length - 1]
    if (!g || g.date !== t.date) { g = { date: t.date, items: [], net: 0 }; groups.push(g) }
    g.items.push(t)
    g.net += t.kind === 'income' ? valueOf(t) : -valueOf(t)
  }

  if (!txs.length) {
    return (
      <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--muted)', fontSize: '13px', border: '1px dashed var(--border)', borderRadius: 'var(--radius-md)' }}>
        No hay movimientos con estos filtros.
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {groups.map(g => (
        <div key={g.date}>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0 4px 6px', fontSize: '11px', color: 'var(--muted)' }}>
            <span style={{ textTransform: 'capitalize', fontWeight: 600, letterSpacing: '0.4px' }}>{dayLabel(g.date)}</span>
            <span style={{ fontFamily: 'var(--font-mono)', color: g.net >= 0 ? INCOME_COLOR : EXPENSE_COLOR }}>
              {g.net >= 0 ? '+' : '−'}{fmtCurrency(Math.abs(g.net), base)}
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {g.items.map(t => {
              const c = t.category_id ? catMap.get(t.category_id) : undefined
              const color = t.kind === 'income' ? INCOME_COLOR : EXPENSE_COLOR
              const pm = PAY_METHODS.find(m => m.id === t.payment_method)
              const method = `${pm?.icon ?? ''} ${methodLabel(t.payment_method)}`.trim()
              const bank = t.bank_account_id ? bankMap.get(t.bank_account_id) : undefined
              const sameAsBase = (base === 'USD' && t.currency === 'USD') || (base === 'VES' && t.currency === 'VES')
              return (
                <div key={t.id} style={{
                  display: 'flex', alignItems: 'center', gap: '10px', padding: isMobile ? '10px' : '10px 12px',
                  background: '#ffffff05', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)',
                }}>
                  <div style={{
                    width: '36px', height: '36px', borderRadius: '10px', flexShrink: 0, fontSize: '17px',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: `${c?.color ?? '#64748B'}1a`, border: `1px solid ${c?.color ?? '#64748B'}40`,
                  }}>{c?.icon ?? '❔'}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '13px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {t.description || c?.name || (t.kind === 'income' ? 'Ingreso' : 'Gasto')}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--muted)', display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                      {t.description && c && <span>{c.name}</span>}
                      <span>{method}</span>
                      {bank && <span>· 🏦 {bank.name}</span>}
                      <span title="Tasa congelada al registrar">· 🔒 {RATE_LABELS[t.rate_source]} {fmtRate(t.currency === 'VES' ? t.usd_rate : t.rate)}</span>
                      {t.savings_goal_id && <span title="Abonado a una meta del Almacén" style={{ display: 'inline-flex', color: '#F0B90B' }}><PiggyBank size={12} /></span>}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: 600, fontFamily: 'var(--font-mono)', color }}>
                      {t.kind === 'income' ? '+' : '−'}{fmtCurrency(t.amount, t.currency)}
                    </div>
                    {!sameAsBase && (
                      <div style={{ fontSize: '10px', color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>≈ {fmtCurrency(valueOf(t), base)}</div>
                    )}
                  </div>
                  {(onEdit || onDelete) && (
                    <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                      {confirm === t.id ? (
                        <>
                          <button type="button" onClick={() => { onDelete?.(t); setConfirm(null) }} style={confirmBtn(EXPENSE_COLOR)}>Borrar</button>
                          <button type="button" onClick={() => setConfirm(null)} style={confirmBtn('var(--muted)')}>No</button>
                        </>
                      ) : (
                        <>
                          {!isMobile && onDuplicate && <IconButton title="Duplicar" onClick={() => onDuplicate(t)}><Copy size={13} /></IconButton>}
                          {onEdit && <IconButton title="Editar" onClick={() => onEdit(t)}><Pencil size={13} /></IconButton>}
                          {onDelete && <IconButton title="Borrar" color={EXPENSE_COLOR} onClick={() => setConfirm(t.id)}><Trash2 size={13} /></IconButton>}
                        </>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ))}
      {!limit && txs.length > shown && (
        <button type="button" onClick={() => setShown(s => s + 60)} style={{
          padding: '10px', borderRadius: 'var(--radius-md)', background: 'transparent', cursor: 'pointer',
          border: '1px dashed var(--border)', color: 'var(--muted)', fontSize: '12px',
        }}>
          Ver más ({txs.length - shown} restantes)
        </button>
      )}
    </div>
  )
}

const confirmBtn = (color: string): React.CSSProperties => ({
  padding: '5px 9px', borderRadius: '7px', fontSize: '11px', cursor: 'pointer',
  background: 'transparent', border: `1px solid ${color}`, color,
})
