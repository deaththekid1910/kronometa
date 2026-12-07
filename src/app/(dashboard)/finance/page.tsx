'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useBreakpoint } from '@/hooks/useBreakpoint'
import { useRates } from '@/hooks/useRates'
import { useXPStore } from '@/store/xpStore'
import { playAchievementSound } from '@/lib/notificationSound'
import {
  FinanceData, CategoryInput, loadFinance, createTransaction, updateTransaction, deleteTransaction,
  createCategory, updateCategory, deleteCategory, saveSettings, saveSnapshot, applyFilters, valueGetter, totals, financeAlerts,
  emptyFilters, monthRange, rateValue, usdSource, fmtCurrency, round2, FIN_ACCENT, INCOME_COLOR, EXPENSE_COLOR,
  convert, defaultSourceFor,
  BankInput, saveBank, archiveBank, addAdjustment, deleteAdjustment, normBank, linkTransactions, RANGE_PRESETS, presetRange, methodLabel, totalsByCurrency,
} from '@/lib/finance'
import { loadSavings, addContribution, adjustBalance, updateSavingsGoal, SAVINGS_GOAL_XP } from '@/lib/savings'
import { localDateKey } from '@/lib/dates'
import type { DebtPayment, FinanceDebt, PayMethod } from '@/types/finance'
import type { BankAccount, BankAdjustment, FinanceCategory, FinanceFilters, FinanceSettings, FinanceTransaction, RatesPayload, TxKind } from '@/types/finance'
import type { SavingsGoalWithProgress } from '@/types/savings'
import Button from '@/components/ui/Button'
import { KpiGrid, ReportPanel } from '@/components/reports/ReportBlocks'
import RatesBar from '@/components/finance/RatesBar'
import TransactionModal, { TxFormResult } from '@/components/finance/TransactionModal'
import TransactionList from '@/components/finance/TransactionList'
import FinanceFiltersBar from '@/components/finance/FinanceFilters'
import AlertsPanel from '@/components/finance/AlertsPanel'
import BudgetsTab from '@/components/finance/BudgetsTab'
import ReportsTab from '@/components/finance/ReportsTab'
import SettingsTab from '@/components/finance/SettingsTab'
import BankTab from '@/components/finance/BankTab'
import CategoriesTab from '@/components/finance/CategoriesTab'
import HistoryTab from '@/components/finance/HistoryTab'
import ResultsTab from '@/components/finance/ResultsTab'
import { cardStyle } from '@/components/finance/ui'
import FinanceTabs from '@/components/finance/FinanceTabs'
import DebtsTab, { DebtPayInput } from '@/components/finance/DebtsTab'
import { DebtsData, DebtInput, loadDebts, saveDebt, deleteDebt, setDebtStatus, addDebtPayment, deleteDebtPayment, debtProgress } from '@/lib/financeDebts'
import {
  Landmark, Plus, Minus, LayoutGrid, List, BarChart2, Wallet, Settings2, Database, Bell, Clock, Building2, FileSpreadsheet, FileText,
  Tags, History, Scale, HandCoins,
} from 'lucide-react'

type Tab = 'summary' | 'movements' | 'reports' | 'results' | 'history' | 'categories' | 'bank' | 'debts' | 'budgets' | 'settings'
const TAB_IDS: Tab[] = ['summary', 'movements', 'reports', 'results', 'history', 'categories', 'bank', 'debts', 'budgets', 'settings']
// Movimientos arranca mostrando todo el historial; Reportes sigue en el mes actual
const allTimeFilters = (): FinanceFilters => ({ ...emptyFilters(), from: '', to: '' })
const TAB_KEY = 'kronometa.finance.tab'

type TxModal = { kind: TxKind; tx?: FinanceTransaction; copyOf?: FinanceTransaction }

export default function FinancePage() {
  const [userId,  setUserId]  = useState('')
  const [data,    setData]    = useState<FinanceData | null>(null)
  const [goals,   setGoals]   = useState<SavingsGoalWithProgress[]>([])
  const [hasBinanceProfile, setHasBinanceProfile] = useState(false)
  const [loading, setLoading] = useState(true)
  const [tab,     setTab]     = useState<Tab>('summary')
  const [filters, setFilters] = useState<FinanceFilters>(emptyFilters)
  const [movFilters, setMovFilters] = useState<FinanceFilters>(allTimeFilters)
  const [exporting, setExporting] = useState<'' | 'xlsx' | 'pdf'>('')
  const [modal,   setModal]   = useState<TxModal | null>(null)
  const [notice,  setNotice]  = useState('')
  const [debts,   setDebts]   = useState<DebtsData>({ debts: [], payments: [], missing: false })

  const addXP    = useXPStore(s => s.addXP)
  const isMobile = useBreakpoint() === 'mobile'

  // Guarda la instantánea del día cuando llegan tasas nuevas
  const onFreshRates = useCallback((r: RatesPayload) => {
    if (!userId) return
    saveSnapshot(userId, r).catch(() => {})
    setData(d => {
      if (!d) return d
      const today = localDateKey()
      const snap = { date: today, bcv_usd: r.bcv_usd, bcv_eur: r.bcv_eur, binance: r.binance.avg }
      return { ...d, snapshots: [...d.snapshots.filter(s => s.date !== today), snap] }
    })
  }, [userId])
  const { rates, loading: ratesLoading, error: ratesError, refresh } = useRates(onFreshRates)

  const reloadGoals = useCallback(async (uid: string) => {
    const s = await loadSavings(uid)
    setGoals(s.goals.filter(g => g.status === 'active'))
    setHasBinanceProfile(!!s.profile)
  }, [])

  useEffect(() => {
    try {
      const saved = localStorage.getItem(TAB_KEY) as Tab | null
      // eslint-disable-next-line react-hooks/set-state-in-effect -- pestaña guardada
      if (saved && TAB_IDS.includes(saved)) setTab(saved)
      // ?tab=debts (al tocar un aviso de deuda) manda sobre la pestaña guardada
      const fromUrl = new URLSearchParams(window.location.search).get('tab') as Tab | null
      if (fromUrl && TAB_IDS.includes(fromUrl)) { setTab(fromUrl); localStorage.setItem(TAB_KEY, fromUrl) }
    } catch {}
    (async () => {
      const { data: { user } } = await createClient().auth.getUser()
      if (!user) { setLoading(false); return }
      setUserId(user.id)
      const [d] = await Promise.all([loadFinance(user.id), reloadGoals(user.id).catch(() => {})])
      setData(d)
      loadDebts(user.id).then(setDebts).catch(() => {})
      setLoading(false)
    })()
  }, [reloadGoals])

  // Si las tasas llegaron antes que el usuario, se guarda la instantánea igual
  useEffect(() => {
    if (userId && rates) saveSnapshot(userId, rates).catch(() => {})
  }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps

  function selectTab(t: Tab) {
    setTab(t)
    try { localStorage.setItem(TAB_KEY, t) } catch {}
  }

  function flash(msg: string) {
    setNotice(msg)
    setTimeout(() => setNotice(''), 3500)
  }

  const settings   = data?.settings ?? null
  const categories = useMemo(() => data?.categories ?? [], [data])
  const txs        = useMemo(() => data?.transactions ?? [], [data])
  const base       = settings?.base_currency ?? 'USD'
  const todayUsd   = settings ? rateValue(usdSource(settings), rates, settings) : null
  // Siempre a la tasa congelada de cada movimiento: los reportes muestran los montos exactos
  const valueOf    = useMemo(() => valueGetter(base, false, todayUsd), [base, todayUsd])

  const filtered = useMemo(() => applyFilters(txs, filters, valueOf), [txs, filters, valueOf])
  const movFiltered = useMemo(() => applyFilters(txs, movFilters, valueOf), [txs, movFilters, valueOf])
  const activeFilters = tab === 'movements' ? movFilters : filters
  const activeFiltered = tab === 'movements' ? movFiltered : filtered
  const setActiveFilters = tab === 'movements' ? setMovFilters : setFilters
  const month    = useMemo(() => { const r = monthRange(0); return txs.filter(t => t.date >= r.from && t.date <= r.to) }, [txs])
  const monthT   = totals(month, valueOf)
  const monthByCur = totalsByCurrency(month)
  const todayT   = totals(txs.filter(t => t.date === localDateKey()), valueOf)
  const allT     = totals(txs, valueOf)
  const alerts   = useMemo(() => financeAlerts(txs, categories), [txs, categories])
  const fmt      = (v: number) => fmtCurrency(v, base)

  // ── Acciones ──────────────────────────────────────────────────────────────

  function upsertLocal(tx: FinanceTransaction) {
    setData(d => d && ({
      ...d,
      transactions: [tx, ...d.transactions.filter(t => t.id !== tx.id)]
        .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at)),
    }))
  }

  async function handleSubmitTx({ tx, goalId }: TxFormResult): Promise<string | null> {
    if (modal?.tx) {
      const { data: saved, error } = await updateTransaction(modal.tx.id, tx)
      if (error || !saved) return 'No se pudo guardar el cambio. Inténtalo de nuevo.'
      upsertLocal(saved)
      setModal(null)
      flash('Movimiento actualizado')
      return null
    }
    const { data: saved, error } = await createTransaction(userId, tx)
    if (error || !saved) return 'No se pudo registrar el movimiento. ¿Ejecutaste supabase/finance.sql?'
    upsertLocal(saved)
    setModal(null)

    if (goalId) {
      const goal = goals.find(g => g.id === goalId)
      const amount = round2(saved.amount_usd)
      const { error: cErr } = await addContribution(userId, goalId, amount, saved.description || 'Desde Finanzas')
      if (cErr) { flash('El gasto se guardó, pero no se pudo abonar a la meta.'); return null }
      if (hasBinanceProfile) await adjustBalance(amount, `Ahorro desde Finanzas${goal ? ` para "${goal.title}"` : ''}`, goalId)
      if (goal && round2(goal.saved + amount) >= goal.target_amount) {
        await updateSavingsGoal(goalId, { status: 'completed', completed_at: new Date().toISOString() })
        addXP(SAVINGS_GOAL_XP)
        playAchievementSound()
        flash(`🎉 ¡Meta "${goal.title}" lograda! +${SAVINGS_GOAL_XP} XP`)
      } else {
        flash(`Gasto registrado y ${fmtCurrency(amount, 'USD')} abonados a "${goal?.title ?? 'la meta'}"`)
      }
      reloadGoals(userId).catch(() => {})
      return null
    }
    flash(saved.kind === 'income' ? 'Ingreso registrado' : 'Gasto registrado')
    return null
  }

  async function handleDelete(tx: FinanceTransaction) {
    const { error } = await deleteTransaction(tx.id)
    if (error) { flash('No se pudo borrar el movimiento.'); return }
    setData(d => d && ({ ...d, transactions: d.transactions.filter(t => t.id !== tx.id) }))
    flash(tx.savings_goal_id ? 'Movimiento borrado (el abono en el Almacén se mantiene)' : 'Movimiento borrado')
  }

  async function handleSaveSettings(s: FinanceSettings): Promise<string | null> {
    const { data: saved, error } = await saveSettings(s)
    if (error || !saved) return 'No se pudieron guardar los ajustes.'
    setData(d => d && ({ ...d, settings: { ...saved, custom_rate: saved.custom_rate != null ? Number(saved.custom_rate) : null } }))
    return null
  }

  function replaceCategory(c: FinanceCategory) {
    const cat = { ...c, monthly_budget: c.monthly_budget != null ? Number(c.monthly_budget) : null }
    setData(d => d && ({ ...d, categories: d.categories.some(x => x.id === cat.id) ? d.categories.map(x => (x.id === cat.id ? cat : x)) : [...d.categories, cat] }))
  }

  async function handleCreateCategoryInline(c: CategoryInput): Promise<FinanceCategory | string> {
    const { data: saved, error } = await createCategory(userId, c)
    if (error || !saved) return 'No se pudo crear la categoría.'
    replaceCategory(saved as FinanceCategory)
    return saved as FinanceCategory
  }

  async function handleSaveBank(b: BankInput, id?: string): Promise<string | null> {
    const { data: saved, error } = await saveBank(userId, b, id)
    if (error || !saved) return 'No se pudo guardar la cuenta. ¿Ejecutaste supabase/finance_v3.sql?'
    const bank = normBank(saved as BankAccount)
    setData(d => d && ({
      ...d,
      banks: (d.banks.some(x => x.id === bank.id) ? d.banks.map(x => (x.id === bank.id ? bank : x)) : [...d.banks, bank])
        .map(x => (bank.is_default && x.id !== bank.id ? { ...x, is_default: false } : x)),
    }))
    flash(id ? 'Cuenta actualizada' : 'Banco agregado')
    return null
  }

  async function handleArchiveBank(b: BankAccount) {
    const { data: saved } = await archiveBank(b.id, !b.archived)
    if (saved) setData(d => d && ({ ...d, banks: d.banks.map(x => (x.id === b.id ? normBank(saved as BankAccount) : x)) }))
  }

  async function handleAddAdjustment(a: Pick<BankAdjustment, 'account_id' | 'kind' | 'amount' | 'note' | 'date'>): Promise<string | null> {
    const { data: saved, error } = await addAdjustment(userId, a)
    if (error || !saved) return 'No se pudo registrar el ajuste.'
    const adj = { ...(saved as BankAdjustment), amount: Number((saved as BankAdjustment).amount) }
    setData(d => d && ({ ...d, adjustments: [adj, ...d.adjustments] }))
    flash(a.kind === 'in' ? 'Entrada registrada en el banco' : 'Salida registrada en el banco')
    return null
  }

  async function handleUnlinkTransactions(ids: string[], acc: BankAccount) {
    const { error } = await linkTransactions(ids, null)
    if (error) { flash('No se pudieron desvincular los movimientos.'); return }
    const set = new Set(ids)
    setData(d => d && ({ ...d, transactions: d.transactions.map(x => (set.has(x.id) ? { ...x, bank_account_id: null } : x)) }))
    flash(`${ids.length} movimiento(s) desvinculados de ${acc.name}`)
  }

  async function handleLinkTransactions(ids: string[], acc: BankAccount) {
    const { error } = await linkTransactions(ids, acc.id)
    if (error) { flash('No se pudieron vincular los movimientos.'); return }
    const set = new Set(ids)
    setData(d => d && ({ ...d, transactions: d.transactions.map(x => (set.has(x.id) ? { ...x, bank_account_id: acc.id } : x)) }))
    flash(`${ids.length} movimiento(s) vinculados a ${acc.name}`)
  }

  async function handleDeleteAdjustment(a: BankAdjustment) {
    const { error } = await deleteAdjustment(a.id)
    if (error) { flash('No se pudo borrar el ajuste.'); return }
    setData(d => d && ({ ...d, adjustments: d.adjustments.filter(x => x.id !== a.id) }))
  }

  // ── Deudas ──
  async function handleSaveDebt(d: DebtInput, id?: string): Promise<string | null> {
    const { data: saved, error, datesSkipped } = await saveDebt(userId, d, id)
    if (error || !saved) return 'No se pudo guardar la deuda. ¿Ejecutaste supabase/finance_debts.sql?'
    // Al editar el monto, el estado pagada/abierta se recalcula
    const pending = debtProgress(saved, debts.payments).pending
    let final = saved
    if (id && saved.status === 'paid' && pending > 0) final = (await setDebtStatus(saved.id, 'open')).data ?? saved
    if (id && saved.status === 'open' && pending <= 0 && debts.payments.some(p => p.debt_id === saved.id)) final = (await setDebtStatus(saved.id, 'paid')).data ?? saved
    setDebts(s => ({ ...s, debts: s.debts.some(x => x.id === final.id) ? s.debts.map(x => (x.id === final.id ? final : x)) : [...s.debts, final] }))
    flash(datesSkipped
      ? 'Deuda guardada sin las fechas: ejecuta supabase/finance_debts_v2.sql en Supabase para guardarlas'
      : id ? 'Deuda actualizada' : `Deuda "${final.name}" registrada`)
    return null
  }

  async function handleDeleteDebt(d: FinanceDebt) {
    const { error } = await deleteDebt(d.id)
    if (error) { flash('No se pudo borrar la deuda.'); return }
    setDebts(s => ({ ...s, debts: s.debts.filter(x => x.id !== d.id), payments: s.payments.filter(p => p.debt_id !== d.id) }))
    flash(`Deuda "${d.name}" borrada`)
  }

  // Un abono es un gasto normal (mueve el saldo de la cuenta) enlazado a la deuda
  async function handlePayDebt(debt: FinanceDebt, p: DebtPayInput): Promise<string | null> {
    if (!settings) return 'Cargando ajustes…'
    const acc = data?.banks.find(b => b.id === p.accountId)
    const source = defaultSourceFor(debt.currency, settings)
    const conv = convert(p.amount, debt.currency, source, rates, settings)
    if (typeof conv === 'string') return conv
    const method: PayMethod = acc?.methods[0] ?? (debt.currency === 'VES' ? 'efectivo_bs' : 'efectivo_usd')
    const { data: tx, error } = await createTransaction(userId, {
      kind: 'expense', amount: p.amount, currency: debt.currency, rate_source: source, ...conv,
      category_id: debt.category_id, description: `Abono a deuda: ${debt.name}${p.note ? ` · ${p.note}` : ''}`,
      date: p.date, payment_method: method, savings_goal_id: null, bank_account_id: acc?.id ?? null,
    })
    if (error || !tx) return 'No se pudo registrar el gasto del abono. Inténtalo de nuevo.'
    const { data: pay, error: pErr } = await addDebtPayment(userId, {
      debt_id: debt.id, amount: p.amount, account_id: acc?.id ?? null, transaction_id: tx.id, date: p.date, note: p.note || null,
    })
    if (pErr || !pay) {
      await deleteTransaction(tx.id)
      return 'No se pudo registrar el abono. ¿Ejecutaste supabase/finance_debts.sql?'
    }
    upsertLocal(tx)
    const payments = [pay, ...debts.payments]
    let final = debt
    if (debtProgress(debt, payments).pending <= 0) final = (await setDebtStatus(debt.id, 'paid')).data ?? { ...debt, status: 'paid' }
    setDebts(s => ({ ...s, payments, debts: s.debts.map(x => (x.id === final.id ? final : x)) }))
    flash(final.status === 'paid' ? `🎉 ¡Deuda "${debt.name}" pagada por completo!` : `Abono de ${fmtCurrency(p.amount, debt.currency)} registrado`)
    return null
  }

  async function handleDeleteDebtPayment(debt: FinanceDebt, p: DebtPayment) {
    if (p.transaction_id) {
      const { error } = await deleteTransaction(p.transaction_id)
      if (error) { flash('No se pudo borrar el gasto del abono.'); return }
      setData(d => d && ({ ...d, transactions: d.transactions.filter(t => t.id !== p.transaction_id) }))
    }
    const { error } = await deleteDebtPayment(p.id)
    if (error) { flash('No se pudo borrar el abono.'); return }
    const payments = debts.payments.filter(x => x.id !== p.id)
    let final = debt
    if (debt.status === 'paid' && debtProgress(debt, payments).pending > 0) final = (await setDebtStatus(debt.id, 'open')).data ?? { ...debt, status: 'open' }
    setDebts(s => ({ ...s, payments, debts: s.debts.map(x => (x.id === final.id ? final : x)) }))
    flash('Abono borrado y su gasto eliminado de Movimientos')
  }

  async function handleReopenDebt(debt: FinanceDebt) {
    const { data: saved } = await setDebtStatus(debt.id, 'open')
    if (saved) setDebts(s => ({ ...s, debts: s.debts.map(x => (x.id === saved.id ? saved : x)) }))
  }

  // Descripción del período y de los filtros para los reportes descargables
  function exportLabels(filters: FinanceFilters) {
    const preset = RANGE_PRESETS.find(p => { const r = presetRange(p.id); return r.from === filters.from && r.to === filters.to })
    const fd = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString('es-VE', { day: 'numeric', month: 'short', year: 'numeric' }) }
    const period = preset && preset.id !== 'all' ? `${preset.label} (${fd(filters.from)} al ${fd(filters.to)})`
      : filters.from || filters.to ? `${filters.from ? fd(filters.from) : 'Inicio'} al ${filters.to ? fd(filters.to) : 'hoy'}` : 'Todo el historial'
    const parts: string[] = []
    if (filters.kind !== 'all') parts.push(filters.kind === 'income' ? 'Solo ingresos' : 'Solo gastos')
    if (filters.categories.length) parts.push(`${filters.categories.length} categoría(s)`)
    if (filters.currency !== 'all') parts.push(`Moneda ${filters.currency}`)
    if (filters.method !== 'all') parts.push(methodLabel(filters.method))
    if (filters.search) parts.push(`"${filters.search}"`)
    parts.push(`Montos en ${base === 'USD' ? 'dólares' : 'bolívares'} a tasa congelada`)
    return { periodLabel: period, filtersLabel: parts.join(' · ') }
  }

  async function handleExport(kind: 'xlsx' | 'pdf') {
    if (!data || !settings) return
    setExporting(kind)
    try {
      const mod = await import('@/lib/financeExport')
      const input = {
        txs: activeFiltered, allTxs: txs, categories, banks: data.banks, adjustments: data.adjustments,
        valueOf, base, rates, customLabel: settings.custom_rate_label, ...exportLabels(activeFilters),
      }
      await (kind === 'xlsx' ? mod.exportExcel(input) : mod.exportPdf(input))
      flash(kind === 'xlsx' ? 'Excel descargado' : 'PDF descargado')
    } catch (e) {
      console.error('[Finanzas] exportar', e)
      flash('No se pudo generar el archivo. Inténtalo de nuevo.')
    } finally {
      setExporting('')
    }
  }

  async function handleSaveCategory(c: CategoryInput, id?: string): Promise<string | null> {
    const { data: saved, error } = id ? await updateCategory(id, c) : await createCategory(userId, c)
    if (error || !saved) return 'No se pudo guardar la categoría.'
    replaceCategory(saved as FinanceCategory)
    return null
  }

  async function handleArchive(c: FinanceCategory, archived: boolean) {
    const { data: saved } = await updateCategory(c.id, { archived })
    if (saved) replaceCategory(saved as FinanceCategory)
  }

  async function handleDeleteCategory(c: FinanceCategory) {
    if (txs.some(t => t.category_id === c.id)) { flash('Esta categoría tiene movimientos: archívala en lugar de borrarla.'); return }
    const { error } = await deleteCategory(c.id)
    if (error) { flash('No se pudo borrar la categoría.'); return }
    setData(d => d && ({ ...d, categories: d.categories.filter(x => x.id !== c.id) }))
    flash(`Categoría "${c.name}" borrada`)
  }

  async function handleSetBudget(c: FinanceCategory, budget: number | null): Promise<string | null> {
    const { data: saved, error } = await updateCategory(c.id, { monthly_budget: budget })
    if (error || !saved) return 'No se pudo guardar'
    replaceCategory(saved as FinanceCategory)
    return null
  }

  // ── Render ────────────────────────────────────────────────────────────────

  const TABS: { id: Tab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'summary',   label: 'Resumen',      icon: <LayoutGrid size={14} /> },
    { id: 'movements', label: 'Movimientos',  icon: <List size={14} />, count: movFiltered.length },
    { id: 'reports',   label: 'Reportes',     icon: <BarChart2 size={14} /> },
    { id: 'results',   label: 'Resultados',   icon: <Scale size={14} /> },
    { id: 'history',   label: 'Historial',    icon: <History size={14} /> },
    { id: 'categories', label: 'Categorías',  icon: <Tags size={14} /> },
    { id: 'bank',      label: 'Bancos',       icon: <Building2 size={14} /> },
    { id: 'debts',     label: 'Deudas',       icon: <HandCoins size={14} />, count: debts.debts.filter(d => d.status === 'open').length },
    { id: 'budgets',   label: 'Presupuestos', icon: <Wallet size={14} />, count: alerts.filter(a => a.id.startsWith('budget')).length },
    { id: 'settings',  label: 'Ajustes',      icon: <Settings2 size={14} /> },
  ]

  return (
    <div style={{
      maxWidth: '1100px', width: '100%', margin: '0 auto', boxSizing: 'border-box',
      padding: isMobile ? '12px' : '24px 20px',
      display: 'flex', flexDirection: 'column', gap: isMobile ? '14px' : '18px',
    }}>
      {/* HEADER */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            width: '36px', height: '36px', borderRadius: '10px', flexShrink: 0,
            background: `${FIN_ACCENT}12`, border: `1px solid ${FIN_ACCENT}40`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Landmark size={18} color={FIN_ACCENT} />
          </div>
          <div>
            <h1 style={{ fontSize: isMobile ? '16px' : '18px', fontWeight: 600, margin: 0 }}>Finanzas</h1>
            <p style={{ fontSize: '12px', color: 'var(--muted)', margin: '2px 0 0' }}>Tus gastos, ingresos y tasas del día</p>
          </div>
        </div>
        {data && !data.missingTables && (
          <div style={{ display: 'flex', gap: '8px' }}>
            <Button size="md" icon={<Minus size={14} />} onClick={() => setModal({ kind: 'expense' })} style={{ background: EXPENSE_COLOR, color: '#0A0E1A' }}>
              Gasto
            </Button>
            <Button size="md" icon={<Plus size={14} />} onClick={() => setModal({ kind: 'income' })} style={{ background: INCOME_COLOR, color: '#0A0E1A' }}>
              Ingreso
            </Button>
          </div>
        )}
      </div>

      {settings && (
        <RatesBar rates={rates} settings={settings} loading={ratesLoading} error={ratesError} isMobile={isMobile}
          onRefresh={refresh} onEditCustom={() => selectTab('settings')} />
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--dim)', fontFamily: 'var(--font-mono)', fontSize: '13px' }}>Cargando…</div>
      ) : !data ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--muted)', fontSize: '13px' }}>Inicia sesión para ver tus finanzas.</div>
      ) : data.missingTables ? (
        <section style={{ ...cardStyle(isMobile), display: 'flex', gap: '12px', alignItems: 'flex-start', borderColor: '#FFB80055' }}>
          <Database size={20} color="var(--amber)" style={{ flexShrink: 0 }} />
          <div style={{ fontSize: '13px', lineHeight: 1.5 }}>
            <strong>Falta preparar la base de datos.</strong> Copia el contenido de <code>supabase/finance.sql</code> y ejecútalo en el editor SQL de Supabase. Luego recarga esta página.
          </div>
        </section>
      ) : (
        <>
          {(data.missingV2 || data.missingV3) && (
            <section style={{ ...cardStyle(isMobile), display: 'flex', gap: '12px', alignItems: 'flex-start', borderColor: '#FFB80055' }}>
              <Database size={20} color="var(--amber)" style={{ flexShrink: 0 }} />
              <div style={{ fontSize: '13px', lineHeight: 1.5 }}>
                <strong>Falta actualizar la base de datos.</strong> Ejecuta {data.missingV2 && <><code>supabase/finance_v2.sql</code> y luego </>}<code>supabase/finance_v3.sql</code> en el editor SQL de Supabase para usar las cuentas (banco, Binance, AirTM, Zinli, efectivo…) y que cada movimiento mueva su saldo. Luego recarga la página.
              </div>
            </section>
          )}
          <FinanceTabs tabs={TABS} active={tab} onChange={selectTab} color={FIN_ACCENT} isMobile={isMobile} />

          {(tab === 'movements' || tab === 'reports') && (
            <>
              <FinanceFiltersBar key={tab} filters={activeFilters} onChange={setActiveFilters} categories={categories} isMobile={isMobile} baseSymbol={base === 'USD' ? '$' : 'Bs'} />
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap', marginTop: '-4px' }}>
                <span style={{ fontSize: '11px', color: 'var(--muted)', alignSelf: 'center', marginRight: 'auto' }}>
                  Descarga lo que ves con los filtros actuales
                </span>
                <Button size="sm" variant="ghost" icon={<FileSpreadsheet size={13} />} disabled={!!exporting || !activeFiltered.length}
                  onClick={() => handleExport('xlsx')} style={{ color: '#00FF88', borderColor: '#00FF8855' }}>
                  {exporting === 'xlsx' ? 'Generando…' : 'Descargar Excel'}
                </Button>
                <Button size="sm" variant="ghost" icon={<FileText size={13} />} disabled={!!exporting || !activeFiltered.length}
                  onClick={() => handleExport('pdf')} style={{ color: '#FF3860', borderColor: '#FF386055' }}>
                  {exporting === 'pdf' ? 'Generando…' : 'Descargar PDF'}
                </Button>
              </div>
            </>
          )}

          {tab === 'summary' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? '10px' : '16px' }}>
              <KpiGrid isMobile={isMobile} items={[
                { label: 'Ingresos del mes', value: fmt(monthT.income), color: INCOME_COLOR },
                { label: 'Gastos del mes', value: fmt(monthT.expense), color: EXPENSE_COLOR },
                { label: 'Balance del mes', value: fmt(monthT.balance), color: monthT.balance >= 0 ? INCOME_COLOR : EXPENSE_COLOR,
                  hint: monthT.income ? `Ahorras el ${monthT.savingsPct}%` : undefined },
                { label: 'Hoy', value: `−${fmt(todayT.expense)}`, color: FIN_ACCENT,
                  hint: todayT.income ? `+${fmt(todayT.income)} ingresos` : `${todayT.count} movimientos` },
              ]} />
              {monthByCur.length > 0 && (
                <div style={{ display: 'flex', gap: '8px 18px', flexWrap: 'wrap', fontSize: '12px', color: 'var(--muted)', padding: '0 2px' }}>
                  <span>Este mes por moneda, sin convertir:</span>
                  {monthByCur.map(c => (
                    <span key={c.currency} style={{ fontFamily: 'var(--font-mono)' }}>
                      <span style={{ color: INCOME_COLOR }}>+{fmtCurrency(c.income, c.currency)}</span>{' '}
                      <span style={{ color: EXPENSE_COLOR }}>−{fmtCurrency(c.expense, c.currency)}</span>
                    </span>
                  ))}
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1.2fr)', gap: isMobile ? '10px' : '16px', alignItems: 'start' }}>
                <ReportPanel title="Alertas y consejos" icon={<Bell size={14} />} color="var(--amber)" isMobile={isMobile}>
                  <AlertsPanel alerts={alerts} />
                  {txs.length > 0 && (
                    <p style={{ margin: '12px 0 0', fontSize: '11px', color: 'var(--muted)' }}>
                      Balance total histórico: <strong style={{ color: allT.balance >= 0 ? INCOME_COLOR : EXPENSE_COLOR, fontFamily: 'var(--font-mono)' }}>{fmt(allT.balance)}</strong>
                    </p>
                  )}
                </ReportPanel>
                <ReportPanel title="Últimos movimientos" icon={<Clock size={14} />} color={FIN_ACCENT} isMobile={isMobile}>
                  {txs.length ? (
                    <>
                      <TransactionList txs={txs.slice(0, 8)} limit={8} categories={categories} banks={data.banks} valueOf={valueOf} base={base} isMobile={isMobile}
                        onEdit={t => setModal({ kind: t.kind, tx: t })} />
                      <button type="button" onClick={() => selectTab('movements')} style={{
                        marginTop: '10px', width: '100%', padding: '8px', borderRadius: 'var(--radius-sm)', cursor: 'pointer',
                        background: 'transparent', border: '1px solid var(--border)', color: 'var(--muted)', fontSize: '12px',
                      }}>Ver todos los movimientos</button>
                    </>
                  ) : (
                    <p style={{ fontSize: '13px', color: 'var(--muted)', margin: 0, lineHeight: 1.5 }}>
                      Aún no hay movimientos. Usa los botones <strong style={{ color: EXPENSE_COLOR }}>Gasto</strong> e <strong style={{ color: INCOME_COLOR }}>Ingreso</strong> para empezar.
                    </p>
                  )}
                </ReportPanel>
              </div>
            </div>
          )}

          {tab === 'movements' && (
            <section style={cardStyle(isMobile)}>
              <div style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '8px' }}>
                Período: <strong style={{ color: 'var(--text)' }}>{exportLabels(movFilters).periodLabel}</strong>
              </div>
              {movFiltered.length > 0 && (() => {
                const t = totals(movFiltered, valueOf)
                return (
                  <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', fontSize: '12px', fontFamily: 'var(--font-mono)', marginBottom: '14px' }}>
                    <span style={{ color: INCOME_COLOR }}>+{fmt(t.income)}</span>
                    <span style={{ color: EXPENSE_COLOR }}>−{fmt(t.expense)}</span>
                    <span>= {fmt(t.balance)}</span>
                    <span style={{ color: 'var(--muted)' }}>{t.count} movimientos</span>
                  </div>
                )
              })()}
              {movFiltered.length === 0 && txs.length > 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--muted)', fontSize: '13px', border: '1px dashed var(--border)', borderRadius: 'var(--radius-md)' }}>
                  No hay movimientos en este período o con estos filtros, pero tienes {txs.length} en total.
                  <div style={{ marginTop: '10px' }}>
                    <Button size="sm" onClick={() => setMovFilters(allTimeFilters())} style={{ background: FIN_ACCENT, color: '#0A0E1A' }}>Ver todos</Button>
                  </div>
                </div>
              ) : (
              <TransactionList txs={movFiltered} categories={categories} banks={data.banks} valueOf={valueOf} base={base} isMobile={isMobile}
                onEdit={t => setModal({ kind: t.kind, tx: t })}
                onDuplicate={t => setModal({ kind: t.kind, copyOf: t })}
                onDelete={handleDelete} />
              )}
            </section>
          )}

          {tab === 'results' && (
            <ResultsTab txs={txs} categories={categories} isMobile={isMobile} onNotice={flash} />
          )}

          {tab === 'history' && (
            <HistoryTab txs={txs} categories={categories} banks={data.banks} valueOf={valueOf} base={base} isMobile={isMobile}
              onEdit={t => setModal({ kind: t.kind, tx: t })}
              onDuplicate={t => setModal({ kind: t.kind, copyOf: t })}
              onDelete={handleDelete} />
          )}

          {tab === 'categories' && (
            <CategoriesTab categories={categories} txs={txs} isMobile={isMobile}
              onSaveCategory={handleSaveCategory} onArchive={handleArchive} onDelete={handleDeleteCategory} />
          )}

          {tab === 'reports' && (
            <ReportsTab txs={filtered} categories={categories} filters={filters} valueOf={valueOf} base={base} snapshots={data.snapshots} isMobile={isMobile} />
          )}

          {tab === 'bank' && (
            <BankTab banks={data.banks} adjustments={data.adjustments} txs={txs} categories={categories} rates={rates}
              settings={data.settings} isMobile={isMobile} missingV2={data.missingV2}
              onSaveBank={handleSaveBank} onArchiveBank={handleArchiveBank}
              onAddAdjustment={handleAddAdjustment} onDeleteAdjustment={handleDeleteAdjustment}
              onLinkTransactions={handleLinkTransactions} onUnlinkTransactions={handleUnlinkTransactions} />
          )}

          {tab === 'debts' && settings && (
            <DebtsTab debts={debts.debts} payments={debts.payments} missing={debts.missing} categories={categories}
              banks={data.banks} rates={rates} settings={settings} isMobile={isMobile}
              onSaveDebt={handleSaveDebt} onDeleteDebt={handleDeleteDebt} onPay={handlePayDebt}
              onDeletePayment={handleDeleteDebtPayment} onReopen={handleReopenDebt} onCreateCategory={handleCreateCategoryInline} />
          )}

          {tab === 'budgets' && (
            <BudgetsTab categories={categories} txs={txs} isMobile={isMobile} onSetBudget={handleSetBudget} />
          )}

          {tab === 'settings' && settings && (
            <SettingsTab settings={settings} categories={categories} rates={rates} isMobile={isMobile}
              onSaveSettings={handleSaveSettings} onSaveCategory={handleSaveCategory} onArchive={handleArchive} />
          )}
        </>
      )}

      {modal && settings && (
        <TransactionModal
          initialKind={modal.kind} tx={modal.tx} copyOf={modal.copyOf}
          categories={categories} banks={data?.banks ?? []} rates={rates} settings={settings} savingsGoals={goals}
          onSubmit={handleSubmitTx} onCreateCategory={handleCreateCategoryInline} onClose={() => setModal(null)}
        />
      )}

      {notice && (
        <div role="status" style={{
          position: 'fixed', bottom: isMobile ? '84px' : '24px', left: '50%', transform: 'translateX(-50%)', zIndex: 10002,
          background: 'var(--surface)', border: `1px solid ${FIN_ACCENT}66`, borderRadius: 'var(--radius-md)',
          padding: '10px 16px', fontSize: '13px', boxShadow: `0 0 24px ${FIN_ACCENT}33`, maxWidth: 'calc(100vw - 32px)',
        }}>
          {notice}
        </div>
      )}
    </div>
  )
}
