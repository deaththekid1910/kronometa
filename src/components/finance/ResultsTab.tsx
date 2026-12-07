'use client'

import { useMemo, useState } from 'react'
import type { FinanceCategory, FinanceTransaction, StatementData } from '@/types/finance'
import { EXPENSE_COLOR, INCOME_COLOR, FIN_ACCENT, CategoryLine, categoryLines, fmtCurrency, inRange, sumLines } from '@/lib/finance'
import { localDateKey } from '@/lib/dates'
import Button from '@/components/ui/Button'
import { ChevronLeft, ChevronRight, FileSpreadsheet, FileText } from 'lucide-react'
import { Chip, Segmented, cardStyle } from './ui'

interface Props {
  txs: FinanceTransaction[]
  categories: FinanceCategory[]
  isMobile: boolean
  onNotice: (msg: string) => void
}

type Mode = 'month' | 'year'
type Cur = 'ves' | 'usd'


function periodOf(mode: Mode, offset: number) {
  const now = new Date()
  if (mode === 'year') {
    const y = now.getFullYear() + offset
    return { from: `${y}-01-01`, to: `${y}-12-31`, label: `Año ${y}` }
  }
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1)
  const last  = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0)
  const label = first.toLocaleDateString('es-VE', { month: 'long', year: 'numeric' })
  return { from: localDateKey(first), to: localDateKey(last), label: label.charAt(0).toUpperCase() + label.slice(1) }
}

const variation = (cur: number, prev: number) => (prev ? Math.round(((cur - prev) / Math.abs(prev)) * 100) : null)

// Estado de resultados: ingresos − gastos por categoría, en Bs y en $ por separado
export default function ResultsTab({ txs, categories, isMobile, onNotice }: Props) {
  const [mode,    setMode]    = useState<Mode>('month')
  const [offset,  setOffset]  = useState(0)
  const [cur,     setCur]     = useState<Cur>('ves')
  const [compare, setCompare] = useState(true)
  const [busy,    setBusy]    = useState<'' | 'xlsx' | 'pdf'>('')

  const period = periodOf(mode, offset)
  const prev   = periodOf(mode, offset - 1)
  const money  = (v: number) => fmtCurrency(v, cur === 'ves' ? 'VES' : 'USD')

  const data: StatementData = useMemo(() => {
    const now  = txs.filter(t => inRange(t, period.from, period.to))
    const back = txs.filter(t => inRange(t, prev.from, prev.to))
    const rows = (kind: 'income' | 'expense') => {
      const a = categoryLines(now, kind, categories)
      const b = categoryLines(back, kind, categories)
      const ids = [...new Set([...a.map(l => l.id), ...b.map(l => l.id)])]
      const find = (list: CategoryLine[], id: string) => list.find(l => l.id === id)
      return ids.map(id => {
        const x = find(a, id), y = find(b, id), meta = x ?? y!
        return { name: meta.name, icon: meta.icon, cur: x ? x[cur] : 0, prev: y ? y[cur] : 0 }
      }).sort((p, q) => q.cur - p.cur || q.prev - p.prev)
    }
    const ti = sumLines(categoryLines(now, 'income', categories))[cur]
    const te = sumLines(categoryLines(now, 'expense', categories))[cur]
    const pi = sumLines(categoryLines(back, 'income', categories))[cur]
    const pe = sumLines(categoryLines(back, 'expense', categories))[cur]
    return {
      title: 'Estado de resultados', periodLabel: period.label, prevLabel: prev.label, currency: cur === 'ves' ? 'VES' : 'USD',
      income: rows('income'), expense: rows('expense'),
      totals: { income: ti, expense: te, net: Math.round((ti - te) * 100) / 100, prevIncome: pi, prevExpense: pe, prevNet: Math.round((pi - pe) * 100) / 100 },
    }
  }, [txs, categories, period.from, period.to, prev.from, prev.to, period.label, prev.label, cur])

  const t = data.totals
  const margin = t.income > 0 ? Math.round((t.net / t.income) * 100) : null
  const isFuture = offset >= 0

  async function exportAs(kind: 'xlsx' | 'pdf') {
    setBusy(kind)
    try {
      const mod = await import('@/lib/financeExport')
      await (kind === 'xlsx' ? mod.exportStatementExcel(data, compare) : mod.exportStatementPdf(data, compare))
      onNotice(kind === 'xlsx' ? 'Excel descargado' : 'PDF descargado')
    } catch (e) {
      console.error('[Finanzas] exportar estado de resultados', e)
      onNotice('No se pudo generar el archivo. Inténtalo de nuevo.')
    } finally {
      setBusy('')
    }
  }

  const cols = compare ? (isMobile ? 'minmax(0, 1fr) auto auto' : 'minmax(0, 1fr) 150px 150px 70px') : 'minmax(0, 1fr) auto'
  const row = (key: string, { label, value, prevValue, bold, color, indent }: { label: React.ReactNode; value: number; prevValue?: number; bold?: boolean; color?: string; indent?: boolean }) => {
    const v = prevValue != null ? variation(value, prevValue) : null
    return (
      <div key={key} style={{
        display: 'grid', gridTemplateColumns: cols, gap: '10px', alignItems: 'center', padding: '6px 0',
        borderBottom: bold ? 'none' : '1px dotted #ffffff14', fontWeight: bold ? 700 : 400, fontSize: bold ? '13px' : '12px',
      }}>
        <span style={{ paddingLeft: indent ? '14px' : 0, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
        <span style={{ fontFamily: 'var(--font-mono)', textAlign: 'right', color: color ?? 'var(--text)' }}>{money(value)}</span>
        {compare && <span style={{ fontFamily: 'var(--font-mono)', textAlign: 'right', color: 'var(--muted)' }}>{money(prevValue ?? 0)}</span>}
        {compare && !isMobile && (
          <span style={{ fontFamily: 'var(--font-mono)', textAlign: 'right', fontSize: '11px', color: v == null ? 'var(--muted)' : v >= 0 ? 'var(--text)' : 'var(--muted)' }}>
            {v == null ? '—' : `${v > 0 ? '+' : ''}${v}%`}
          </span>
        )}
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <section style={{ ...cardStyle(isMobile), display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button type="button" aria-label="Período anterior" onClick={() => setOffset(o => o - 1)} style={navBtn}><ChevronLeft size={16} /></button>
            <strong style={{ fontSize: '14px', minWidth: '150px', textAlign: 'center' }}>{period.label}</strong>
            <button type="button" aria-label="Período siguiente" disabled={isFuture} onClick={() => setOffset(o => Math.min(0, o + 1))} style={{ ...navBtn, opacity: isFuture ? 0.35 : 1 }}><ChevronRight size={16} /></button>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ width: '150px' }}>
              <Segmented value={mode} onChange={m => { setMode(m); setOffset(0) }} color={FIN_ACCENT} options={[{ id: 'month', label: 'Mes' }, { id: 'year', label: 'Año' }]} />
            </div>
            <div style={{ width: '150px' }}>
              <Segmented value={cur} onChange={setCur} color={FIN_ACCENT} options={[{ id: 'ves', label: 'Bs' }, { id: 'usd', label: '$' }]} />
            </div>
            <Chip active={compare} color={FIN_ACCENT} onClick={() => setCompare(v => !v)}>Comparar con {mode === 'month' ? 'mes' : 'año'} anterior</Chip>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <Button size="sm" variant="ghost" icon={<FileSpreadsheet size={13} />} disabled={!!busy} onClick={() => exportAs('xlsx')}
            style={{ color: '#00FF88', borderColor: '#00FF8855' }}>{busy === 'xlsx' ? 'Generando…' : 'Descargar Excel'}</Button>
          <Button size="sm" variant="ghost" icon={<FileText size={13} />} disabled={!!busy} onClick={() => exportAs('pdf')}
            style={{ color: '#FF3860', borderColor: '#FF386055' }}>{busy === 'pdf' ? 'Generando…' : 'Descargar PDF'}</Button>
        </div>
      </section>

      <section style={{ ...cardStyle(isMobile) }}>
        {compare && (
          <div style={{ display: 'grid', gridTemplateColumns: cols, gap: '10px', fontSize: '10px', color: 'var(--muted)', letterSpacing: '0.5px', paddingBottom: '6px', borderBottom: '1px solid var(--border)' }}>
            <span>CONCEPTO</span>
            <span style={{ textAlign: 'right' }}>{period.label.toUpperCase()}</span>
            <span style={{ textAlign: 'right' }}>{prev.label.toUpperCase()}</span>
            {!isMobile && <span style={{ textAlign: 'right' }}>VAR.</span>}
          </div>
        )}

        <h4 style={{ ...heading, color: INCOME_COLOR }}>Ingresos</h4>
        {data.income.length === 0 && <p style={emptyNote}>Sin ingresos en el período.</p>}
        {data.income.map(r => row(`i-${r.name}`, { indent: true, label: <>{r.icon} {r.name}</>, value: r.cur, prevValue: compare ? r.prev : undefined }))}
        {row('ti', { bold: true, label: 'Total ingresos', value: t.income, prevValue: compare ? t.prevIncome : undefined, color: INCOME_COLOR })}

        <h4 style={{ ...heading, color: EXPENSE_COLOR }}>Gastos</h4>
        {data.expense.length === 0 && <p style={emptyNote}>Sin gastos en el período.</p>}
        {data.expense.map(r => row(`e-${r.name}`, { indent: true, label: <>{r.icon} {r.name}</>, value: r.cur, prevValue: compare ? r.prev : undefined }))}
        {row('te', { bold: true, label: 'Total gastos', value: t.expense, prevValue: compare ? t.prevExpense : undefined, color: EXPENSE_COLOR })}

        <div style={{ borderTop: '2px solid var(--border)', marginTop: '10px', paddingTop: '6px' }}>
          {row('net', { bold: true, label: t.net >= 0 ? 'RESULTADO NETO (ganancia)' : 'RESULTADO NETO (pérdida)', value: t.net, prevValue: compare ? t.prevNet : undefined, color: t.net >= 0 ? INCOME_COLOR : EXPENSE_COLOR })}
          <div style={{ fontSize: '12px', color: 'var(--muted)', textAlign: 'right' }}>
            Margen: <strong style={{ color: 'var(--text)', fontFamily: 'var(--font-mono)' }}>{margin == null ? '—' : `${margin}%`}</strong>
            <span> (neto ÷ ingresos)</span>
          </div>
        </div>
      </section>

      <p style={{ margin: 0, fontSize: '11px', color: 'var(--muted)', lineHeight: 1.5 }}>
        Cada columna usa el monto congelado de cada movimiento en {cur === 'ves' ? 'bolívares' : 'dólares'}: no cambia con la tasa del día.
        Los ajustes de cuenta (entradas y salidas manuales del banco) no cuentan como ingreso ni gasto.
      </p>
    </div>
  )
}

const navBtn: React.CSSProperties = {
  width: '30px', height: '30px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
  background: 'transparent', border: '1px solid var(--border)', color: 'var(--text)',
}
const heading: React.CSSProperties = { margin: '14px 0 4px', fontSize: '12px', letterSpacing: '0.8px', textTransform: 'uppercase' }
const emptyNote: React.CSSProperties = { margin: '4px 0', fontSize: '12px', color: 'var(--muted)' }
