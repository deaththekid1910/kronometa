import { createClient } from '@/lib/supabase'
import { localDateKey } from '@/lib/dates'
import { round2 } from '@/lib/savings'
import type {
  BaseCurrency, Currency, FinanceAlert, FinanceCategory, FinanceFilters, FinanceSettings,
  FinanceTransaction, PayMethod, RateSnapshot, BankAccount, BankAdjustment, AccountCurrency, AccountKind, RateSource, RatesPayload, TxKind,
} from '@/types/finance'

export { parseAmount, round2 } from '@/lib/savings'

// ── Catálogos ───────────────────────────────────────────────────────────────

export const CURRENCY_LIST: { id: Currency; label: string; symbol: string }[] = [
  { id: 'VES',  label: 'Bolívares', symbol: 'Bs.' },
  { id: 'USD',  label: 'Dólares',   symbol: '$' },
  { id: 'EUR',  label: 'Euros',     symbol: '€' },
  { id: 'USDT', label: 'USDT',      symbol: '₮' },
  { id: 'USDC', label: 'USDC',      symbol: 'USDC' },
]

export const RATE_LABELS: Record<RateSource, string> = {
  bcv_usd: 'BCV $',
  bcv_eur: 'BCV €',
  binance: 'Binance',
  custom:  'Personalizada',
}

// `bank: true` = medio nacional que se vincula con una cuenta de banco
export const PAY_METHODS: { id: PayMethod; label: string; icon: string; color: string; bank?: boolean }[] = [
  { id: 'efectivo_bs',   label: 'Efectivo Bs',   icon: '💵', color: '#00FF88' },
  { id: 'efectivo_usd',  label: 'Efectivo $',    icon: '💲', color: '#7CFFCB' },
  { id: 'pago_movil',    label: 'Pago móvil',    icon: '📱', color: '#00F5FF', bank: true },
  { id: 'transferencia', label: 'Transferencia', icon: '🏦', color: '#4D7CFF', bank: true },
  { id: 'tarjeta',       label: 'Tarjeta',       icon: '💳', color: '#B026FF', bank: true },
  { id: 'zinli',         label: 'Zinli',         icon: '🟣', color: '#8B5CF6' },
  { id: 'wally',         label: 'Wally',         icon: '🟢', color: '#22C55E' },
  { id: 'airtm',         label: 'AirTM',         icon: '🔵', color: '#3B82F6' },
  { id: 'zelle',         label: 'Zelle',         icon: '⚡', color: '#A855F7' },
  { id: 'binance',       label: 'Binance',       icon: '🟡', color: '#F0B90B' },
  { id: 'otro',          label: 'Otro',          icon: '➕', color: '#94A3B8' },
]

export const isBankMethod = (m: PayMethod) => !!PAY_METHODS.find(p => p.id === m)?.bank
export const methodLabel  = (m: string) => PAY_METHODS.find(p => p.id === m)?.label ?? (m === 'efectivo' ? 'Efectivo' : m)

// Iconos para categorías propias, agrupados para el selector
export const ICON_GROUPS: { label: string; icons: string[] }[] = [
  { label: 'Comida',      icons: ['🍔', '🍕', '🌮', '🍗', '🥩', '🥖', '🥛', '🍳', '☕', '🍺', '🍷', '🥤', '🍰', '🍎', '🥦', '🛒'] },
  { label: 'Transporte',  icons: ['🚌', '🚗', '🏍️', '🚕', '⛽', '🛞', '🅿️', '🚇', '✈️', '🚲', '🛵', '🧳'] },
  { label: 'Hogar',       icons: ['🏠', '💡', '💧', '🔥', '📶', '📺', '🛋️', '🧹', '🧺', '🔧', '🪴', '🔑'] },
  { label: 'Salud',       icons: ['💊', '🩺', '🦷', '👓', '🏥', '💉', '🧴', '💆', '🏋️', '🧘'] },
  { label: 'Personal',    icons: ['👕', '👟', '👜', '💄', '✂️', '💍', '⌚', '🎒', '🧢', '👶', '🐶', '🐱'] },
  { label: 'Ocio',        icons: ['🎬', '🎮', '🎵', '🎧', '📚', '🎨', '⚽', '🏖️', '🎉', '🎁', '🎟️', '📷'] },
  { label: 'Trabajo y dinero', icons: ['💼', '💻', '🏪', '📈', '📉', '💰', '💵', '💳', '🪙', '🏦', '🧾', '📊', '🤝', '🛠️', '📦', '🎓'] },
  { label: 'Otros',       icons: ['💸', '🎯', '⭐', '❤️', '🙏', '📱', '🧠', '🌐', '❔', '➕'] },
]

export const FIN_ICONS = ICON_GROUPS.flatMap(g => g.icons)

const DEFAULT_CATEGORIES: { name: string; kind: TxKind; icon: string; color: string }[] = [
  { name: 'Comida',      kind: 'expense', icon: '🍔', color: '#FFB800' },
  { name: 'Mercado',     kind: 'expense', icon: '🛒', color: '#00FF88' },
  { name: 'Transporte',  kind: 'expense', icon: '🚌', color: '#00F5FF' },
  { name: 'Servicios',   kind: 'expense', icon: '💡', color: '#B026FF' },
  { name: 'Hogar',       kind: 'expense', icon: '🏠', color: '#FF8A00' },
  { name: 'Salud',       kind: 'expense', icon: '💊', color: '#FF3860' },
  { name: 'Ocio',        kind: 'expense', icon: '🎬', color: '#FF4FD8' },
  { name: 'Compras',     kind: 'expense', icon: '👕', color: '#4D7CFF' },
  { name: 'Educación',   kind: 'expense', icon: '📚', color: '#7CFFCB' },
  { name: 'Otros gastos', kind: 'expense', icon: '🧾', color: '#94A3B8' },
  { name: 'Sueldo',      kind: 'income',  icon: '💼', color: '#00FF88' },
  { name: 'Freelance',   kind: 'income',  icon: '💻', color: '#00F5FF' },
  { name: 'Ventas',      kind: 'income',  icon: '🏪', color: '#FFB800' },
  { name: 'Inversiones', kind: 'income',  icon: '📈', color: '#B026FF' },
  { name: 'Regalos',     kind: 'income',  icon: '🎁', color: '#FF4FD8' },
  { name: 'Otros ingresos', kind: 'income', icon: '🪙', color: '#94A3B8' },
]

export const INCOME_COLOR  = '#00FF88'
export const EXPENSE_COLOR = '#FF3860'
export const FIN_ACCENT    = '#00E0A4'

// ── Formato ─────────────────────────────────────────────────────────────────

const nf = (digits = 2) => new Intl.NumberFormat('es-VE', { minimumFractionDigits: digits, maximumFractionDigits: digits })

export function fmtCurrency(amount: number, currency: Currency | BaseCurrency): string {
  if (amount < 0) return `-${fmtCurrency(-amount, currency)}`
  const n = nf(2).format(amount)
  switch (currency) {
    case 'VES':  return `Bs. ${n}`
    case 'EUR':  return `€${n}`
    case 'USDT': return `${n} USDT`
    case 'USDC': return `${n} USDC`
    default:     return `$${n}`
  }
}

export const fmtRate = (r: number | null | undefined) => (r ? nf(2).format(r) : '—')

// ── Tasas ───────────────────────────────────────────────────────────────────

export function rateValue(source: RateSource, rates: RatesPayload | null, settings: FinanceSettings | null): number | null {
  if (source === 'custom') return settings?.custom_rate ?? null
  if (!rates) return null
  if (source === 'bcv_usd') return rates.bcv_usd
  if (source === 'bcv_eur') return rates.bcv_eur
  return rates.binance.avg
}

// Tasa sugerida según la moneda del movimiento
export function defaultSourceFor(currency: Currency, settings: FinanceSettings | null): RateSource {
  if (currency === 'EUR')  return 'bcv_eur'
  if (currency === 'USDT' || currency === 'USDC') return 'binance'
  return settings?.default_rate_source && settings.default_rate_source !== 'bcv_eur' ? settings.default_rate_source : 'bcv_usd'
}

// Tasa de referencia del $ (para pasar Bs y € a $)
export function usdSource(settings: FinanceSettings | null): RateSource {
  const s = settings?.default_rate_source
  return s === 'binance' || s === 'custom' ? s : 'bcv_usd'
}

export interface Converted { rate: number; usd_rate: number; amount_ves: number; amount_usd: number }

// Fija la tasa del momento y los montos convertidos de un movimiento
export function convert(
  amount: number, currency: Currency, source: RateSource,
  rates: RatesPayload | null, settings: FinanceSettings | null,
): Converted | string {
  if (currency === 'VES') {
    // La tasa elegida se congela con el movimiento: así el reporte en $ es exacto
    const usdRate = rateValue(source === 'bcv_eur' ? 'bcv_usd' : source, rates, settings)
    if (!usdRate) return `La tasa ${RATE_LABELS[source]} no está disponible para convertir los bolívares.`
    return { rate: 1, usd_rate: usdRate, amount_ves: round2(amount), amount_usd: round2(amount / usdRate) }
  }
  const rate = rateValue(source, rates, settings)
  if (!rate) return `La tasa ${RATE_LABELS[source]} no está disponible.`
  const ves = round2(amount * rate)
  if (currency === 'USD' || currency === 'USDT' || currency === 'USDC') {
    return { rate, usd_rate: rate, amount_ves: ves, amount_usd: round2(amount) }
  }
  // EUR → Bs con la tasa elegida, y Bs → $ con la tasa de referencia del $
  const usdRate = rateValue(usdSource(settings), rates, settings) ?? rateValue('bcv_usd', rates, settings)
  if (!usdRate) return 'No hay tasa del dólar disponible para convertir los euros.'
  return { rate, usd_rate: usdRate, amount_ves: ves, amount_usd: round2(ves / usdRate) }
}

// ── Carga ───────────────────────────────────────────────────────────────────

export interface FinanceData {
  settings: FinanceSettings
  categories: FinanceCategory[]
  transactions: FinanceTransaction[]
  snapshots: RateSnapshot[]
  banks: BankAccount[]
  adjustments: BankAdjustment[]
  missingTables: boolean
  missingV2: boolean              // falta ejecutar supabase/finance_v2.sql
  missingV3: boolean              // falta ejecutar supabase/finance_v3.sql
}

const isMissing = (e: { code?: string; message: string } | null) =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|could not find/i.test(e.message))

const num = (v: unknown) => (v == null ? null : Number(v))

function normTx(t: FinanceTransaction): FinanceTransaction {
  return {
    ...t,
    amount: Number(t.amount), rate: Number(t.rate), usd_rate: Number(t.usd_rate),
    amount_ves: Number(t.amount_ves), amount_usd: Number(t.amount_usd),
    bank_account_id: t.bank_account_id ?? null,
  }
}

// Supabase devuelve como máximo 1000 filas por consulta: se pagina
async function loadAllTransactions(userId: string) {
  const supabase = createClient()
  const out: FinanceTransaction[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('finance_transactions').select('*')
      .eq('user_id', userId).order('date', { ascending: false }).order('created_at', { ascending: false })
      .range(from, from + 999)
    if (error) return { data: out, error }
    out.push(...(data as FinanceTransaction[]).map(normTx))
    if (!data || data.length < 1000) return { data: out, error: null }
  }
}

export async function loadFinance(userId: string): Promise<FinanceData> {
  const supabase = createClient()
  const [setRes, catRes, txRes, snapRes, bankRes, adjRes, v3Res] = await Promise.all([
    supabase.from('finance_settings').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('finance_categories').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
    loadAllTransactions(userId),
    supabase.from('fx_rate_snapshots').select('date, bcv_usd, bcv_eur, binance')
      .eq('user_id', userId).order('date', { ascending: true }).limit(366),
    supabase.from('bank_accounts').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
    supabase.from('bank_adjustments').select('*').eq('user_id', userId)
      .order('date', { ascending: false }).order('created_at', { ascending: false }),
    supabase.from('bank_accounts').select('methods, kind').limit(1),
  ])

  const missing = [setRes.error, catRes.error, txRes.error].some(isMissing)
  const settings: FinanceSettings = setRes.data
    ? { ...setRes.data, custom_rate: num(setRes.data.custom_rate) }
    : { user_id: userId, base_currency: 'USD', default_rate_source: 'bcv_usd', custom_rate: null, custom_rate_label: 'Personalizada' }

  let categories = ((catRes.data || []) as FinanceCategory[]).map(c => ({ ...c, monthly_budget: num(c.monthly_budget) }))
  // Primer uso: se crean las categorías por defecto
  if (!missing && !catRes.error && categories.length === 0) {
    const { data } = await supabase.from('finance_categories')
      .insert(DEFAULT_CATEGORIES.map(c => ({ ...c, user_id: userId }))).select()
    categories = ((data || []) as FinanceCategory[]).map(c => ({ ...c, monthly_budget: num(c.monthly_budget) }))
  }

  return {
    settings,
    categories,
    transactions: txRes.data,
    snapshots: ((snapRes.data || []) as RateSnapshot[]).map(s => ({
      date: s.date, bcv_usd: num(s.bcv_usd), bcv_eur: num(s.bcv_eur), binance: num(s.binance),
    })),
    banks: ((bankRes.data || []) as BankAccount[]).map(normBank),
    adjustments: ((adjRes.data || []) as BankAdjustment[]).map(a => ({ ...a, amount: Number(a.amount) })),
    missingTables: missing,
    missingV2: !missing && [bankRes.error, adjRes.error].some(isMissing),
    missingV3: !missing && !bankRes.error && !!v3Res.error,
  }
}

export const normBank = (b: BankAccount): BankAccount => ({
  ...b, initial_balance: Number(b.initial_balance), kind: b.kind ?? 'bank',
  methods: b.methods ?? ['pago_movil', 'transferencia', 'tarjeta'],
})

// Plantillas de cuentas: bancos nacionales en Bs y billeteras en divisas
export const ACCOUNT_PRESETS: { id: string; label: string; icon: string; kind: AccountKind; currency: AccountCurrency; methods: PayMethod[]; color: string }[] = [
  { id: 'bank',     label: 'Banco nacional', icon: '🏦', kind: 'bank',   currency: 'VES',  methods: ['pago_movil', 'transferencia', 'tarjeta'], color: '#4D7CFF' },
  { id: 'binance',  label: 'Binance',        icon: '🟡', kind: 'wallet', currency: 'USDT', methods: ['binance'],      color: '#F0B90B' },
  { id: 'airtm',    label: 'AirTM',          icon: '🔵', kind: 'wallet', currency: 'USD',  methods: ['airtm'],        color: '#3B82F6' },
  { id: 'zinli',    label: 'Zinli',          icon: '🟣', kind: 'wallet', currency: 'USD',  methods: ['zinli'],        color: '#8B5CF6' },
  { id: 'wally',    label: 'Wally',          icon: '🟢', kind: 'wallet', currency: 'USD',  methods: ['wally'],        color: '#22C55E' },
  { id: 'zelle',    label: 'Zelle',          icon: '⚡', kind: 'wallet', currency: 'USD',  methods: ['zelle'],        color: '#A855F7' },
  { id: 'cash_bs',  label: 'Efectivo Bs',    icon: '💵', kind: 'cash',   currency: 'VES',  methods: ['efectivo_bs'],  color: '#00FF88' },
  { id: 'cash_usd', label: 'Efectivo $',     icon: '💲', kind: 'cash',   currency: 'USD',  methods: ['efectivo_usd'], color: '#7CFFCB' },
]

export const accountIcon = (a: BankAccount) =>
  a.kind === 'bank' ? '🏦' : PAY_METHODS.find(m => m.id === a.methods[0])?.icon ?? '👛'

// Cuenta que mueve un medio de pago (la predeterminada primero)
export function accountForMethod(method: PayMethod, accounts: BankAccount[]): BankAccount | undefined {
  const list = accounts.filter(a => !a.archived && a.methods.includes(method))
  return list.find(a => a.is_default) ?? list[0]
}

// ── Escritura ───────────────────────────────────────────────────────────────

export type TxInput = Omit<FinanceTransaction, 'id' | 'user_id' | 'created_at'>

export async function createTransaction(userId: string, tx: TxInput) {
  // Sin banco no se envía la columna (así funciona aunque falte finance_v2.sql)
  const { bank_account_id, ...rest } = tx
  const row = bank_account_id ? tx : rest
  const { data, error } = await createClient().from('finance_transactions')
    .insert({ ...row, user_id: userId }).select().single()
  return { data: data ? normTx(data as FinanceTransaction) : null, error }
}

export async function updateTransaction(id: string, tx: Partial<TxInput>) {
  const { data, error } = await createClient().from('finance_transactions')
    .update(tx).eq('id', id).select().single()
  return { data: data ? normTx(data as FinanceTransaction) : null, error }
}

export async function deleteTransaction(id: string) {
  return createClient().from('finance_transactions').delete().eq('id', id)
}

export type CategoryInput = Pick<FinanceCategory, 'name' | 'kind' | 'icon' | 'color' | 'monthly_budget'>

export async function createCategory(userId: string, c: CategoryInput) {
  return createClient().from('finance_categories').insert({ ...c, user_id: userId }).select().single()
}

export async function deleteCategory(id: string) {
  return createClient().from('finance_categories').delete().eq('id', id)
}

export async function updateCategory(id: string, patch: Partial<FinanceCategory>) {
  return createClient().from('finance_categories').update(patch).eq('id', id).select().single()
}

export async function saveSettings(s: FinanceSettings) {
  return createClient().from('finance_settings')
    .upsert({ ...s, updated_at: new Date().toISOString() }).select().single()
}

export async function saveSnapshot(userId: string, rates: RatesPayload) {
  if (!rates.bcv_usd && !rates.binance.avg) return
  await createClient().from('fx_rate_snapshots').upsert({
    user_id: userId, date: localDateKey(),
    bcv_usd: rates.bcv_usd, bcv_eur: rates.bcv_eur, binance: rates.binance.avg,
    updated_at: new Date().toISOString(),
  })
}

// ── Banco ───────────────────────────────────────────────────────────────────

export type BankInput = Pick<BankAccount, 'name' | 'bank' | 'currency' | 'initial_balance' | 'color' | 'is_default' | 'kind' | 'methods'>

export async function saveBank(userId: string, b: BankInput, id?: string) {
  const sb = createClient()
  // Solo una cuenta puede ser la predeterminada
  if (b.is_default) await sb.from('bank_accounts').update({ is_default: false }).eq('user_id', userId)
    .overlaps('methods', b.methods).neq('id', id ?? '00000000-0000-0000-0000-000000000000')
  const q = id
    ? sb.from('bank_accounts').update(b).eq('id', id)
    : sb.from('bank_accounts').insert({ ...b, user_id: userId })
  return q.select().single()
}

export async function archiveBank(id: string, archived: boolean) {
  return createClient().from('bank_accounts').update({ archived, is_default: false }).eq('id', id).select().single()
}

export async function addAdjustment(userId: string, a: Pick<BankAdjustment, 'account_id' | 'kind' | 'amount' | 'note' | 'date'>) {
  return createClient().from('bank_adjustments').insert({ ...a, user_id: userId }).select().single()
}

export async function deleteAdjustment(id: string) {
  return createClient().from('bank_adjustments').delete().eq('id', id)
}

// Monto de un movimiento en la moneda de la cuenta (Bs exactos o $ con la tasa congelada)
export const txInAccount = (t: FinanceTransaction, acc: BankAccount) => {
  if (acc.currency === 'VES') return t.amount_ves
  // Cuenta en divisas: si el movimiento fue en $, USDT o USDC se usa el monto exacto
  return t.currency === 'USD' || t.currency === 'USDT' || t.currency === 'USDC' ? t.amount : t.amount_usd
}

export async function linkTransactions(ids: string[], accountId: string | null) {
  return createClient().from('finance_transactions').update({ bank_account_id: accountId }).in('id', ids)
}

export interface BankSummary { balance: number; income: number; expense: number; adjIn: number; adjOut: number }

export function bankSummary(acc: BankAccount, txs: FinanceTransaction[], adjs: BankAdjustment[]): BankSummary {
  let income = 0, expense = 0, adjIn = 0, adjOut = 0
  for (const t of txs) {
    if (t.bank_account_id !== acc.id) continue
    if (t.kind === 'income') income += txInAccount(t, acc)
    else expense += txInAccount(t, acc)
  }
  for (const a of adjs) {
    if (a.account_id !== acc.id) continue
    if (a.kind === 'in') adjIn += a.amount
    else adjOut += a.amount
  }
  return {
    balance: round2(acc.initial_balance + income - expense + adjIn - adjOut),
    income: round2(income), expense: round2(expense), adjIn: round2(adjIn), adjOut: round2(adjOut),
  }
}

// ── Fechas ──────────────────────────────────────────────────────────────────

export const monthKey = (date: string) => date.slice(0, 7)          // 'YYYY-MM'

export function monthRange(offset = 0): { from: string; to: string } {
  const d = new Date()
  const first = new Date(d.getFullYear(), d.getMonth() + offset, 1)
  const last  = new Date(d.getFullYear(), d.getMonth() + offset + 1, 0)
  return { from: localDateKey(first), to: localDateKey(last) }
}

export type RangePreset = 'today' | 'week' | 'month' | 'last_month' | 'quarter' | 'year' | 'all'

export const RANGE_PRESETS: { id: RangePreset; label: string }[] = [
  { id: 'today',      label: 'Hoy' },
  { id: 'week',       label: '7 días' },
  { id: 'month',      label: 'Este mes' },
  { id: 'last_month', label: 'Mes pasado' },
  { id: 'quarter',    label: '3 meses' },
  { id: 'year',       label: 'Este año' },
  { id: 'all',        label: 'Todo' },
]

export function presetRange(p: RangePreset): { from: string; to: string } {
  const now = new Date()
  const today = localDateKey(now)
  const ago = (days: number) => localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days))
  switch (p) {
    case 'today':      return { from: today, to: today }
    case 'week':       return { from: ago(6), to: today }
    case 'month':      return monthRange(0)
    case 'last_month': return monthRange(-1)
    case 'quarter':    return { from: localDateKey(new Date(now.getFullYear(), now.getMonth() - 2, 1)), to: today }
    case 'year':       return { from: `${now.getFullYear()}-01-01`, to: today }
    default:           return { from: '', to: '' }
  }
}

export function emptyFilters(): FinanceFilters {
  return { kind: 'all', categories: [], ...monthRange(0), currency: 'all', method: 'all', search: '', min: '', max: '' }
}

// ── Filtros y agregados ─────────────────────────────────────────────────────

export type ValueOf = (t: FinanceTransaction) => number

// Valor de un movimiento en la moneda base. En Bs puede ser a tasa histórica
// (lo que valía ese día) o a tasa de hoy (su valor en $ por la tasa actual).
export function valueGetter(base: BaseCurrency, atToday: boolean, todayUsdRate: number | null): ValueOf {
  if (base === 'USD') return t => t.amount_usd
  if (atToday && todayUsdRate) return t => t.amount_usd * todayUsdRate
  return t => t.amount_ves
}

export function applyFilters(txs: FinanceTransaction[], f: FinanceFilters, valueOf: ValueOf): FinanceTransaction[] {
  const q   = f.search.trim().toLowerCase()
  const min = f.min ? parseFloat(f.min.replace(',', '.')) : NaN
  const max = f.max ? parseFloat(f.max.replace(',', '.')) : NaN
  return txs.filter(t => {
    if (f.kind !== 'all' && t.kind !== f.kind) return false
    const day = t.date.slice(0, 10)
    if (f.from && day < f.from) return false
    if (f.to && day > f.to) return false
    if (f.currency !== 'all' && t.currency !== f.currency) return false
    if (f.method !== 'all' && t.payment_method !== f.method) return false
    if (f.categories.length) {
      const key = t.category_id ?? 'none'
      if (!f.categories.includes(key)) return false
    }
    if (q && !(t.description || '').toLowerCase().includes(q)) return false
    const v = valueOf(t)
    if (Number.isFinite(min) && v < min) return false
    if (Number.isFinite(max) && v > max) return false
    return true
  })
}

export interface Totals { income: number; expense: number; balance: number; count: number; savingsPct: number }

export function totals(txs: FinanceTransaction[], valueOf: ValueOf): Totals {
  let income = 0, expense = 0
  for (const t of txs) {
    if (t.kind === 'income') income += valueOf(t)
    else expense += valueOf(t)
  }
  const balance = income - expense
  return {
    income: round2(income), expense: round2(expense), balance: round2(balance), count: txs.length,
    savingsPct: income > 0 ? Math.round((balance / income) * 100) : 0,
  }
}

export interface CategorySum { id: string; name: string; icon: string; color: string; value: number; count: number; pct: number }

export function byCategory(txs: FinanceTransaction[], kind: TxKind, cats: FinanceCategory[], valueOf: ValueOf): CategorySum[] {
  const map = new Map<string, CategorySum>()
  const catMap = new Map(cats.map(c => [c.id, c]))
  for (const t of txs) {
    if (t.kind !== kind) continue
    const c = t.category_id ? catMap.get(t.category_id) : undefined
    const id = c?.id ?? 'none'
    const cur = map.get(id) ?? { id, name: c?.name ?? 'Sin categoría', icon: c?.icon ?? '❔', color: c?.color ?? '#64748B', value: 0, count: 0, pct: 0 }
    cur.value += valueOf(t)
    cur.count += 1
    map.set(id, cur)
  }
  const list  = [...map.values()].sort((a, b) => b.value - a.value)
  const total = list.reduce((a, c) => a + c.value, 0) || 1
  return list.map(c => ({ ...c, value: round2(c.value), pct: Math.round((c.value / total) * 100) }))
}

export interface FlowPoint { key: string; label: string; income: number; expense: number; balance: number }

// Ingresos vs. gastos agrupados por día (rangos cortos) o por mes
export function flowSeries(txs: FinanceTransaction[], valueOf: ValueOf, by: 'day' | 'month'): FlowPoint[] {
  const map = new Map<string, FlowPoint>()
  for (const t of txs) {
    const key = by === 'day' ? t.date : monthKey(t.date)
    const p = map.get(key) ?? { key, label: '', income: 0, expense: 0, balance: 0 }
    if (t.kind === 'income') p.income += valueOf(t)
    else p.expense += valueOf(t)
    map.set(key, p)
  }
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key)).map(p => {
    const [y, m, d] = p.key.split('-').map(Number)
    const label = by === 'day'
      ? new Date(y, m - 1, d).toLocaleDateString('es-VE', { day: 'numeric', month: 'short' })
      : new Date(y, m - 1, 1).toLocaleDateString('es-VE', { month: 'short', year: '2-digit' })
    return { ...p, label, income: round2(p.income), expense: round2(p.expense), balance: round2(p.income - p.expense) }
  })
}

// Balance acumulado a lo largo del período
export function cumulative(points: FlowPoint[]): (FlowPoint & { total: number })[] {
  let acc = 0
  return points.map(p => ({ ...p, total: round2((acc += p.balance)) }))
}

// Gasto de cada categoría en un mes (en $, para comparar con el presupuesto)
export function monthSpendByCategory(txs: FinanceTransaction[], month: string): Map<string, number> {
  const m = new Map<string, number>()
  for (const t of txs) {
    if (t.kind !== 'expense' || monthKey(t.date) !== month || !t.category_id) continue
    m.set(t.category_id, (m.get(t.category_id) ?? 0) + t.amount_usd)
  }
  return m
}

// ── Alertas ─────────────────────────────────────────────────────────────────

export function financeAlerts(txs: FinanceTransaction[], cats: FinanceCategory[]): FinanceAlert[] {
  const alerts: FinanceAlert[] = []
  const usd = (t: FinanceTransaction) => t.amount_usd
  const thisMonth = monthKey(localDateKey())
  const lastMonth = monthKey(monthRange(-1).from)
  const cur  = txs.filter(t => monthKey(t.date) === thisMonth)
  const prev = txs.filter(t => monthKey(t.date) === lastMonth)
  const spend     = monthSpendByCategory(txs, thisMonth)
  const prevSpend = monthSpendByCategory(txs, lastMonth)
  const f = (n: number) => fmtCurrency(n, 'USD')

  // Presupuestos
  for (const c of cats) {
    if (c.kind !== 'expense' || !c.monthly_budget || c.archived) continue
    const s = spend.get(c.id) ?? 0
    const pct = Math.round((s / c.monthly_budget) * 100)
    if (pct >= 100) {
      alerts.push({ id: `budget-over-${c.id}`, level: 'danger', title: `${c.icon} ${c.name}: presupuesto superado`,
        detail: `Llevas ${f(s)} de ${f(c.monthly_budget)} este mes (${pct}%).` })
    } else if (pct >= 80) {
      alerts.push({ id: `budget-near-${c.id}`, level: 'warning', title: `${c.icon} ${c.name}: cerca del límite`,
        detail: `Has usado el ${pct}% del presupuesto (${f(s)} de ${f(c.monthly_budget)}).` })
    }
  }

  const t = totals(cur, usd)
  if (t.expense > 0 && t.expense > t.income) {
    alerts.push({ id: 'overspend', level: 'danger', title: 'Gastas más de lo que ingresas',
      detail: `Este mes: gastos ${f(t.expense)} frente a ingresos ${f(t.income)} (déficit de ${f(t.expense - t.income)}).` })
  } else if (t.income > 0 && t.savingsPct >= 20) {
    alerts.push({ id: 'saving', level: 'success', title: '¡Vas bien este mes!',
      detail: `Estás ahorrando el ${t.savingsPct}% de tus ingresos (${f(t.balance)}).` })
  }

  // Dónde gastas más
  const topExp = byCategory(cur, 'expense', cats, usd)[0]
  if (topExp && topExp.value > 0) {
    alerts.push({ id: 'top-expense', level: 'info', title: `Donde más gastas: ${topExp.icon} ${topExp.name}`,
      detail: `${f(topExp.value)} este mes, el ${topExp.pct}% de tus gastos.` })
  }
  const topInc = byCategory(cur, 'income', cats, usd)[0]
  if (topInc && topInc.value > 0) {
    alerts.push({ id: 'top-income', level: 'info', title: `Tu principal ingreso: ${topInc.icon} ${topInc.name}`,
      detail: `${f(topInc.value)} este mes, el ${topInc.pct}% de tus ingresos.` })
  }

  // Subidas fuertes frente al mes pasado (proyectando el mes en curso)
  const day = new Date().getDate()
  const daysInMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate()
  if (day >= 7) {
    for (const c of cats) {
      const before = prevSpend.get(c.id) ?? 0
      const now = spend.get(c.id) ?? 0
      if (before < 5) continue
      const projected = (now / day) * daysInMonth
      const up = Math.round(((projected - before) / before) * 100)
      if (up >= 30) {
        alerts.push({ id: `rise-${c.id}`, level: 'warning', title: `${c.icon} ${c.name} va en aumento`,
          detail: `A este ritmo cerrarías el mes en ${f(projected)}, un ${up}% más que el mes pasado (${f(before)}).` })
      }
    }
  }

  // Día atípico en los últimos 7 días
  const daily = new Map<string, number>()
  for (const x of txs) if (x.kind === 'expense') daily.set(x.date, (daily.get(x.date) ?? 0) + x.amount_usd)
  const days = [...daily.values()]
  if (days.length >= 7) {
    const avg = days.reduce((a, b) => a + b, 0) / days.length
    const weekAgo = localDateKey(new Date(Date.now() - 6 * 86400000))
    const spike = [...daily.entries()].filter(([d, v]) => d >= weekAgo && v > avg * 2 && v - avg > 5)
      .sort((a, b) => b[1] - a[1])[0]
    if (spike) {
      const [y, m, d] = spike[0].split('-').map(Number)
      alerts.push({ id: `spike-${spike[0]}`, level: 'warning', title: 'Día de gasto inusual',
        detail: `El ${new Date(y, m - 1, d).toLocaleDateString('es-VE', { weekday: 'long', day: 'numeric' })} gastaste ${f(spike[1])}, más del doble de tu promedio diario (${f(avg)}).` })
    }
  }

  if (prev.length === 0 && cur.length === 0) return []
  const order = { danger: 0, warning: 1, success: 2, info: 3 }
  return alerts.sort((a, b) => order[a.level] - order[b.level])
}

// ── Totales sin convertir ───────────────────────────────────────────────────

export interface CurrencyTotals { currency: Currency; income: number; expense: number; balance: number; count: number }

// Totales en la moneda original de cada movimiento: los Bs quedan en Bs y los $ en $
export function totalsByCurrency(txs: FinanceTransaction[]): CurrencyTotals[] {
  const map = new Map<Currency, CurrencyTotals>()
  for (const t of txs) {
    const cur = map.get(t.currency) ?? { currency: t.currency, income: 0, expense: 0, balance: 0, count: 0 }
    if (t.kind === 'income') cur.income += t.amount
    else cur.expense += t.amount
    cur.count += 1
    map.set(t.currency, cur)
  }
  const order = CURRENCY_LIST.map(c => c.id)
  return [...map.values()]
    .sort((a, b) => order.indexOf(a.currency) - order.indexOf(b.currency))
    .map(c => ({ ...c, income: round2(c.income), expense: round2(c.expense), balance: round2(c.income - c.expense) }))
}

// Totales de una categoría en Bs y en $, cada uno con el monto congelado del movimiento
export interface CategoryLine { id: string; name: string; icon: string; color: string; ves: number; usd: number; count: number }

export function categoryLines(txs: FinanceTransaction[], kind: TxKind, cats: FinanceCategory[]): CategoryLine[] {
  const map = new Map<string, CategoryLine>()
  const catMap = new Map(cats.map(c => [c.id, c]))
  for (const t of txs) {
    if (t.kind !== kind) continue
    const c = t.category_id ? catMap.get(t.category_id) : undefined
    const id = c?.id ?? 'none'
    const cur = map.get(id) ?? { id, name: c?.name ?? 'Sin categoría', icon: c?.icon ?? '❔', color: c?.color ?? '#64748B', ves: 0, usd: 0, count: 0 }
    cur.ves += t.amount_ves
    cur.usd += t.amount_usd
    cur.count += 1
    map.set(id, cur)
  }
  return [...map.values()]
    .map(c => ({ ...c, ves: round2(c.ves), usd: round2(c.usd) }))
    .sort((a, b) => b.usd - a.usd || b.ves - a.ves)
}

export const sumLines = (lines: CategoryLine[]) =>
  ({ ves: round2(lines.reduce((a, l) => a + l.ves, 0)), usd: round2(lines.reduce((a, l) => a + l.usd, 0)), count: lines.reduce((a, l) => a + l.count, 0) })

export const inRange = (t: FinanceTransaction, from: string, to: string) => {
  const d = t.date.slice(0, 10)
  return (!from || d >= from) && (!to || d <= to)
}
