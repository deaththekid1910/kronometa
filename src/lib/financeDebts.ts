import { createClient } from '@/lib/supabase'
import { round2 } from '@/lib/savings'
import type { DebtPayment, FinanceDebt } from '@/types/finance'

// ── Deudas con abonos ───────────────────────────────────────────────────────
// Cada abono es un gasto normal en finance_transactions (mueve el saldo de su
// cuenta con la lógica de siempre) más una fila en finance_debt_payments.

const isMissing = (e: { code?: string; message: string } | null) =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|could not find/i.test(e.message))

const normDebt = (d: FinanceDebt): FinanceDebt => ({ ...d, amount: Number(d.amount), due_date: d.due_date ?? null, alert_date: d.alert_date ?? null })
const normPay  = (p: DebtPayment): DebtPayment => ({ ...p, amount: Number(p.amount) })

export interface DebtsData { debts: FinanceDebt[]; payments: DebtPayment[]; missing: boolean }

export async function loadDebts(userId: string): Promise<DebtsData> {
  const sb = createClient()
  const [d, p] = await Promise.all([
    sb.from('finance_debts').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
    sb.from('finance_debt_payments').select('*').eq('user_id', userId)
      .order('date', { ascending: false }).order('created_at', { ascending: false }),
  ])
  return {
    debts: ((d.data || []) as FinanceDebt[]).map(normDebt),
    payments: ((p.data || []) as DebtPayment[]).map(normPay),
    missing: isMissing(d.error) || isMissing(p.error),
  }
}

export type DebtInput = Pick<FinanceDebt, 'name' | 'amount' | 'currency' | 'category_id' | 'icon' | 'color' | 'note' | 'due_date' | 'alert_date'>

// ¿Faltan las columnas due_date / alert_date? (no se ha ejecutado finance_debts_v2.sql)
const isMissingDateCols = (e: { code?: string; message: string } | null) =>
  !!e && (e.code === 'PGRST204' || e.code === '42703') && /due_date|alert_date/i.test(e.message)

export async function saveDebt(userId: string, d: DebtInput, id?: string) {
  const sb = createClient()
  const run = (row: Partial<DebtInput>) => {
    const q = id ? sb.from('finance_debts').update(row).eq('id', id) : sb.from('finance_debts').insert({ ...row, user_id: userId })
    return q.select().single()
  }
  let { data, error } = await run(d)
  let datesSkipped = false
  // Sin las columnas nuevas, se guarda igual sin las fechas
  if (isMissingDateCols(error)) {
    const { due_date: _due, alert_date: _alert, ...rest } = d // eslint-disable-line @typescript-eslint/no-unused-vars
    ;({ data, error } = await run(rest))
    datesSkipped = !error && !!(d.due_date || d.alert_date)
  }
  return { data: data ? normDebt(data as FinanceDebt) : null, error, datesSkipped }
}

export async function deleteDebt(id: string) {
  return createClient().from('finance_debts').delete().eq('id', id)
}

export async function setDebtStatus(id: string, status: FinanceDebt['status']) {
  const { data, error } = await createClient().from('finance_debts')
    .update({ status, paid_at: status === 'paid' ? new Date().toISOString() : null }).eq('id', id).select().single()
  return { data: data ? normDebt(data as FinanceDebt) : null, error }
}

export async function addDebtPayment(userId: string, p: Pick<DebtPayment, 'debt_id' | 'amount' | 'account_id' | 'transaction_id' | 'date' | 'note'>) {
  const { data, error } = await createClient().from('finance_debt_payments').insert({ ...p, user_id: userId }).select().single()
  return { data: data ? normPay(data as DebtPayment) : null, error }
}

export async function deleteDebtPayment(id: string) {
  return createClient().from('finance_debt_payments').delete().eq('id', id)
}

export interface DebtProgress { paid: number; pending: number; pct: number; count: number }

export function debtProgress(debt: FinanceDebt, payments: DebtPayment[]): DebtProgress {
  const own = payments.filter(p => p.debt_id === debt.id)
  const paid = round2(own.reduce((a, p) => a + p.amount, 0))
  const pending = round2(Math.max(0, debt.amount - paid))
  const pct = debt.amount > 0 ? Math.min(100, Math.round((paid / debt.amount) * 100)) : 0
  return { paid, pending, pct, count: own.length }
}
