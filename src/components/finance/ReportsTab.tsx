'use client'

import type { BaseCurrency, FinanceCategory, FinanceFilters, FinanceTransaction, RateSnapshot } from '@/types/finance'
import {
  EXPENSE_COLOR, INCOME_COLOR, FIN_ACCENT, PAY_METHODS, ValueOf, byCategory, cumulative, flowSeries, fmtCurrency, totals,
} from '@/lib/finance'
import { localDateKey } from '@/lib/dates'
import { KpiGrid, PanelGrid, ReportPanel, EmptyNote } from '@/components/reports/ReportBlocks'
import SlicePie from '@/components/reports/SlicePie'
import { BalanceChart, CategoryBars, FlowChart, RateHistoryChart } from './FinanceCharts'
import { PieChart, TrendingUp, TrendingDown, BarChart3, LineChart, Receipt, Coins, CreditCard } from 'lucide-react'

interface Props {
  txs: FinanceTransaction[]                 // ya filtrados
  categories: FinanceCategory[]
  filters: FinanceFilters
  valueOf: ValueOf
  base: BaseCurrency
  snapshots: RateSnapshot[]
  isMobile: boolean
}

function daysBetween(from: string, to: string) {
  const [a, b] = [from, to].map(s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getTime() })
  return Math.max(1, Math.round((b - a) / 86400000) + 1)
}

export default function ReportsTab({ txs, categories, filters, valueOf, base, snapshots, isMobile }: Props) {
  const fmt = (v: number) => fmtCurrency(v, base)
  const t = totals(txs, valueOf)

  const dates = txs.map(x => x.date).sort()
  const from = filters.from || dates[0] || localDateKey()
  const to   = filters.to || localDateKey()
  const span = daysBetween(from, to > localDateKey() ? localDateKey() : to)
  const by: 'day' | 'month' = span <= 62 ? 'day' : 'month'

  const flow = flowSeries(txs, valueOf, by)
  const expCats = byCategory(txs, 'expense', categories, valueOf)
  const incCats = byCategory(txs, 'income', categories, valueOf)
  const topExpenses = txs.filter(x => x.kind === 'expense').sort((a, b) => valueOf(b) - valueOf(a)).slice(0, 5)
  const catMap = new Map(categories.map(c => [c.id, c]))

  const methods = PAY_METHODS.map((m, i) => ({
    key: m.id, label: m.label,
    value: txs.filter(x => x.kind === 'expense' && x.payment_method === m.id).reduce((a, x) => a + valueOf(x), 0),
    color: ['#00F5FF', '#B026FF', '#00FF88', '#FFB800', '#4D7CFF', '#F0B90B', '#94A3B8'][i],
  })).filter(m => m.value > 0)

  if (!txs.length) {
    return <EmptyNote>No hay movimientos en este período o con estos filtros. Cambia el rango de fechas o registra tu primer movimiento.</EmptyNote>
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? '10px' : '16px' }}>
      <KpiGrid isMobile={isMobile} items={[
        { label: 'Ingresos', value: fmt(t.income), color: INCOME_COLOR, hint: `${txs.filter(x => x.kind === 'income').length} movimientos` },
        { label: 'Gastos', value: fmt(t.expense), color: EXPENSE_COLOR, hint: `${txs.filter(x => x.kind === 'expense').length} movimientos` },
        { label: 'Balance', value: fmt(t.balance), color: t.balance >= 0 ? INCOME_COLOR : EXPENSE_COLOR, hint: t.income ? `${t.savingsPct}% de lo que ingresó` : undefined },
        { label: 'Gasto promedio / día', value: fmt(t.expense / span), color: FIN_ACCENT, hint: `en ${span} ${span === 1 ? 'día' : 'días'}` },
      ]} />

      <ReportPanel wide title="Ingresos vs. gastos" subtitle={by === 'day' ? 'Por día' : 'Por mes'} icon={<BarChart3 size={14} />} color={FIN_ACCENT} isMobile={isMobile}>
        <FlowChart data={flow} base={base} height={isMobile ? 210 : 260} />
      </ReportPanel>

      <PanelGrid isMobile={isMobile} split>
        <ReportPanel title="¿En qué gastas?" icon={<PieChart size={14} />} color={EXPENSE_COLOR} isMobile={isMobile}>
          {expCats.length
            ? <SlicePie data={expCats.map(c => ({ key: c.id, label: `${c.icon} ${c.name}`, value: c.value, color: c.color }))} format={fmt} center={{ value: fmt(t.expense), label: 'gastos' }} />
            : <EmptyNote>Sin gastos</EmptyNote>}
        </ReportPanel>
        <ReportPanel title="Donde más gastas" subtitle="Ranking de categorías" icon={<TrendingDown size={14} />} color={EXPENSE_COLOR} isMobile={isMobile}>
          {expCats.length ? <CategoryBars items={expCats.slice(0, 8)} base={base} color={EXPENSE_COLOR} /> : <EmptyNote>Sin gastos</EmptyNote>}
        </ReportPanel>
      </PanelGrid>

      <PanelGrid isMobile={isMobile} split>
        <ReportPanel title="¿De dónde viene tu dinero?" icon={<PieChart size={14} />} color={INCOME_COLOR} isMobile={isMobile}>
          {incCats.length
            ? <SlicePie data={incCats.map(c => ({ key: c.id, label: `${c.icon} ${c.name}`, value: c.value, color: c.color }))} format={fmt} center={{ value: fmt(t.income), label: 'ingresos' }} />
            : <EmptyNote>Sin ingresos</EmptyNote>}
        </ReportPanel>
        <ReportPanel title="Principales ingresos" subtitle="Ranking de fuentes" icon={<TrendingUp size={14} />} color={INCOME_COLOR} isMobile={isMobile}>
          {incCats.length ? <CategoryBars items={incCats.slice(0, 8)} base={base} color={INCOME_COLOR} /> : <EmptyNote>Sin ingresos</EmptyNote>}
        </ReportPanel>
      </PanelGrid>

      <PanelGrid isMobile={isMobile}>
        <ReportPanel title="Balance acumulado" subtitle="Cómo crece o baja tu dinero en el período" icon={<LineChart size={14} />} color={FIN_ACCENT} isMobile={isMobile}>
          <BalanceChart data={cumulative(flow)} base={base} />
        </ReportPanel>
        <ReportPanel title="Gastos más grandes" icon={<Receipt size={14} />} color={EXPENSE_COLOR} isMobile={isMobile}>
          {topExpenses.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {topExpenses.map(x => {
                const c = x.category_id ? catMap.get(x.category_id) : undefined
                const [y, m, d] = x.date.split('-').map(Number)
                return (
                  <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px' }}>
                    <span style={{ fontSize: '16px' }}>{c?.icon ?? '❔'}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.description || c?.name || 'Gasto'}</div>
                      <div style={{ fontSize: '10px', color: 'var(--muted)' }}>{new Date(y, m - 1, d).toLocaleDateString('es-VE', { day: 'numeric', month: 'short' })}</div>
                    </div>
                    <span style={{ fontFamily: 'var(--font-mono)', color: EXPENSE_COLOR }}>{fmt(valueOf(x))}</span>
                  </div>
                )
              })}
            </div>
          ) : <EmptyNote>Sin gastos</EmptyNote>}
        </ReportPanel>
      </PanelGrid>

      <PanelGrid isMobile={isMobile}>
        <ReportPanel title="Gastos por método de pago" icon={<CreditCard size={14} />} color="#B026FF" isMobile={isMobile}>
          {methods.length ? <SlicePie data={methods} format={fmt} /> : <EmptyNote>Sin gastos</EmptyNote>}
        </ReportPanel>
        <ReportPanel title="Evolución de las tasas" subtitle="Se guarda un registro cada día que abres Finanzas" icon={<Coins size={14} />} color="#F0B90B" isMobile={isMobile}>
          {snapshots.length ? <RateHistoryChart data={snapshots.slice(-90)} /> : <EmptyNote>Aún no hay historial de tasas.</EmptyNote>}
        </ReportPanel>
      </PanelGrid>
    </div>
  )
}
