'use client'

import { useState } from 'react'
import type { FinanceCategory, FinanceTransaction } from '@/types/finance'
import { EXPENSE_COLOR, FIN_ACCENT, fmtCurrency, monthKey, monthSpendByCategory, parseAmount } from '@/lib/finance'
import { localDateKey } from '@/lib/dates'
import { fieldInput } from '@/components/savings/Modal'
import { Pencil, Check, X } from 'lucide-react'
import { IconButton, cardStyle } from './ui'

interface Props {
  categories: FinanceCategory[]
  txs: FinanceTransaction[]
  isMobile: boolean
  onSetBudget: (cat: FinanceCategory, budget: number | null) => Promise<string | null>
}

function barColor(pct: number) {
  if (pct >= 100) return EXPENSE_COLOR
  if (pct >= 80) return '#FFB800'
  return '#00FF88'
}

// Presupuesto mensual (en $) de cada categoría de gasto
export default function BudgetsTab({ categories, txs, isMobile, onSetBudget }: Props) {
  const month = monthKey(localDateKey())
  const spend = monthSpendByCategory(txs, month)
  const cats  = categories.filter(c => c.kind === 'expense' && !c.archived)
  const withBudget = cats.filter(c => c.monthly_budget)
  const totalBudget = withBudget.reduce((a, c) => a + (c.monthly_budget ?? 0), 0)
  const totalSpent  = withBudget.reduce((a, c) => a + (spend.get(c.id) ?? 0), 0)
  const pctTotal = totalBudget ? Math.round((totalSpent / totalBudget) * 100) : 0
  const now = new Date()
  const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1
  const monthName = now.toLocaleDateString('es-VE', { month: 'long', year: 'numeric' })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <section style={cardStyle(isMobile)}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', alignItems: 'baseline' }}>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--muted)', textTransform: 'capitalize' }}>Presupuesto de {monthName}</div>
            <div style={{ fontSize: '20px', fontWeight: 700, fontFamily: 'var(--font-mono)', marginTop: '4px' }}>
              {fmtCurrency(totalSpent, 'USD')} <span style={{ fontSize: '13px', color: 'var(--muted)', fontWeight: 500 }}>de {fmtCurrency(totalBudget, 'USD')}</span>
            </div>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--muted)', textAlign: 'right' }}>
            {totalBudget > totalSpent
              ? <>Te quedan <strong style={{ color: 'var(--text)' }}>{fmtCurrency(totalBudget - totalSpent, 'USD')}</strong> · {fmtCurrency((totalBudget - totalSpent) / daysLeft, 'USD')}/día por {daysLeft} días</>
              : totalBudget ? <strong style={{ color: EXPENSE_COLOR }}>Te pasaste {fmtCurrency(totalSpent - totalBudget, 'USD')}</strong> : 'Define un límite en las categorías de abajo'}
          </div>
        </div>
        <div style={{ height: '8px', background: 'var(--border)', borderRadius: '6px', overflow: 'hidden', marginTop: '12px' }}>
          <div style={{ width: `${Math.min(100, pctTotal)}%`, height: '100%', background: barColor(pctTotal), transition: 'width 0.6s ease' }} />
        </div>
        <p style={{ margin: '8px 0 0', fontSize: '11px', color: 'var(--muted)' }}>
          Los presupuestos se miden en dólares. Recibirás una alerta al llegar al 80% y al superar el 100%.
        </p>
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
        {cats.map(c => <BudgetCard key={c.id} cat={c} spent={spend.get(c.id) ?? 0} onSave={b => onSetBudget(c, b)} />)}
      </div>
    </div>
  )
}

function BudgetCard({ cat, spent, onSave }: { cat: FinanceCategory; spent: number; onSave: (b: number | null) => Promise<string | null> }) {
  const [editing, setEditing] = useState(false)
  const [raw, setRaw] = useState(cat.monthly_budget ? String(cat.monthly_budget) : '')
  const [err, setErr] = useState('')
  const budget = cat.monthly_budget
  const pct = budget ? Math.round((spent / budget) * 100) : 0

  async function save() {
    const v = raw.trim() ? parseAmount(raw) : null
    if (v !== null && (!Number.isFinite(v) || v <= 0)) { setErr('Monto no válido'); return }
    const e = await onSave(v)
    if (e) setErr(e)
    else { setErr(''); setEditing(false) }
  }

  return (
    <div style={{
      padding: '12px 14px', borderRadius: 'var(--radius-md)', background: 'var(--surface)',
      border: `1px solid ${budget && pct >= 80 ? `${barColor(pct)}55` : 'var(--border)'}`,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <span style={{ fontSize: '18px' }}>{cat.icon}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '13px', fontWeight: 600 }}>{cat.name}</div>
          <div style={{ fontSize: '11px', color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
            {fmtCurrency(spent, 'USD')}{budget ? ` / ${fmtCurrency(budget, 'USD')} · ${pct}%` : ' este mes · sin límite'}
          </div>
        </div>
        {editing ? (
          <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
            <input autoFocus value={raw} onChange={e => setRaw(e.target.value)} inputMode="decimal" placeholder="$ límite"
              onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false) }}
              aria-label={`Límite mensual de ${cat.name}`} style={{ ...fieldInput, width: '90px', padding: '6px 8px', fontSize: '12px' }} />
            <IconButton title="Guardar" color={FIN_ACCENT} onClick={save}><Check size={13} /></IconButton>
            <IconButton title="Cancelar" onClick={() => setEditing(false)}><X size={13} /></IconButton>
          </div>
        ) : (
          <IconButton title="Editar límite" onClick={() => setEditing(true)}><Pencil size={13} /></IconButton>
        )}
      </div>
      {budget && (
        <div style={{ height: '6px', background: 'var(--border)', borderRadius: '4px', overflow: 'hidden', marginTop: '10px' }}>
          <div style={{ width: `${Math.min(100, pct)}%`, height: '100%', background: barColor(pct), transition: 'width 0.6s ease' }} />
        </div>
      )}
      {editing && <p style={{ margin: '6px 0 0', fontSize: '10px', color: err ? 'var(--red)' : 'var(--muted)' }}>{err || 'Déjalo vacío para quitar el límite.'}</p>}
    </div>
  )
}
