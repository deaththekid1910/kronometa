export type TxKind     = 'income' | 'expense'
export type Currency   = 'VES' | 'USD' | 'EUR' | 'USDT' | 'USDC'
export type AccountCurrency = 'VES' | 'USD' | 'USDT' | 'USDC'
export type AccountKind = 'bank' | 'wallet' | 'cash'
export type RateSource = 'bcv_usd' | 'bcv_eur' | 'binance' | 'custom'
export type PayMethod  =
  | 'efectivo_bs' | 'efectivo_usd' | 'pago_movil' | 'transferencia' | 'tarjeta'
  | 'zinli' | 'wally' | 'airtm' | 'zelle' | 'binance' | 'otro'

export interface BankAccount {
  id: string
  user_id: string
  name: string
  bank: string
  currency: AccountCurrency
  kind: AccountKind
  methods: PayMethod[]             // medios de pago que mueven esta cuenta
  initial_balance: number
  color: string
  is_default: boolean
  archived: boolean
  created_at: string
}

export interface BankAdjustment {
  id: string
  user_id: string
  account_id: string
  kind: 'in' | 'out'
  amount: number
  note: string | null
  date: string
  created_at: string
}
export type BaseCurrency = 'USD' | 'VES'

// Lo que devuelve /api/rates (Bs por 1 unidad)
export interface RatesPayload {
  bcv_usd: number | null
  bcv_eur: number | null
  binance: { buy: number | null; sell: number | null; avg: number | null }
  bcv_date: string | null           // fecha valor publicada por el BCV
  updated_at: string                // cuándo se consultaron las fuentes
  stale: { bcv: boolean; binance: boolean }   // true = falló la fuente y es el último valor bueno
}

export interface FinanceSettings {
  user_id: string
  base_currency: BaseCurrency
  default_rate_source: RateSource
  custom_rate: number | null
  custom_rate_label: string
  updated_at?: string
}

export interface FinanceCategory {
  id: string
  user_id: string
  name: string
  kind: TxKind
  icon: string
  color: string
  monthly_budget: number | null     // en $
  archived: boolean
  created_at: string
}

export interface FinanceTransaction {
  id: string
  user_id: string
  kind: TxKind
  amount: number
  currency: Currency
  rate_source: RateSource
  rate: number                      // Bs por 1 unidad de `currency`
  usd_rate: number                  // Bs por 1 $ usado para `amount_usd`
  amount_ves: number
  amount_usd: number
  category_id: string | null
  description: string | null
  date: string                      // 'YYYY-MM-DD'
  payment_method: PayMethod
  savings_goal_id: string | null
  bank_account_id: string | null
  created_at: string
}

export interface RateSnapshot {
  date: string
  bcv_usd: number | null
  bcv_eur: number | null
  binance: number | null
}

export interface FinanceFilters {
  kind: 'all' | TxKind
  categories: string[]              // vacío = todas · 'none' = sin categoría
  from: string                      // 'YYYY-MM-DD' o ''
  to: string
  currency: 'all' | Currency
  method: 'all' | PayMethod
  search: string
  min: string
  max: string
}

export type AlertLevel = 'danger' | 'warning' | 'info' | 'success'

export interface FinanceAlert {
  id: string
  level: AlertLevel
  title: string
  detail: string
}

// Estado de resultados de un período, en una sola moneda (montos congelados)
export interface StatementRow { name: string; icon: string; cur: number; prev: number }
export interface StatementData {
  title: string; periodLabel: string; prevLabel: string; currency: 'VES' | 'USD'
  income: StatementRow[]; expense: StatementRow[]
  totals: { income: number; expense: number; net: number; prevIncome: number; prevExpense: number; prevNet: number }
}

// Deudas con abonos (supabase/finance_debts.sql)
export interface FinanceDebt {
  id: string
  user_id: string
  name: string
  amount: number                    // monto total, en `currency`
  currency: Currency
  category_id: string | null
  icon: string
  color: string
  note: string | null
  status: 'open' | 'paid'
  paid_at: string | null
  created_at: string
  due_date?: string | null          // YYYY-MM-DD, opcional (finance_debts_v2.sql)
  alert_date?: string | null        // YYYY-MM-DD, día del aviso, opcional
}

export interface DebtPayment {
  id: string
  user_id: string
  debt_id: string
  amount: number                    // en la moneda de la deuda
  account_id: string | null
  transaction_id: string | null     // gasto creado en finance_transactions
  date: string
  note: string | null
  created_at: string
}
