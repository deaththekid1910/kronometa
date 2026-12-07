// Fechas de vencimiento y de alerta de las deudas, y el ritmo de pago.
// Módulo puro (sin Supabase): lo usan la pestaña Deudas, el aviso con la app
// abierta (PushNotificationSetup) y el push del servidor (pushReminders).

export const DEBT_REMINDER_TIME = '09:00'
export const DEBTS_URL = '/finance?tab=debts'

// Días entre dos fechas YYYY-MM-DD (b - a), sin depender de la zona horaria
export function daysBetween(a: string, b: string): number {
  const toUTC = (s: string) => {
    const [y, m, d] = s.slice(0, 10).split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((toUTC(b) - toUTC(a)) / 864e5)
}

// Fecha local YYYY-MM-DD de un timestamp (created_at)
export function localDateOf(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// «vence hoy», «vence mañana», «vence en 3 días», «venció ayer», «venció hace 2 días»
export function dueLabel(due: string, today: string): string {
  const n = daysBetween(today, due)
  if (n === 0) return 'vence hoy'
  if (n === 1) return 'vence mañana'
  if (n > 1) return `vence en ${n} días`
  if (n === -1) return 'venció ayer'
  return `venció hace ${-n} días`
}

// Formato de dinero sin depender de lib/finance (que usa el cliente del navegador)
export function fmtMoney(amount: number, currency: string): string {
  const n = new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)
  switch (currency) {
    case 'VES':  return `Bs. ${n}`
    case 'EUR':  return `€${n}`
    case 'USDT': return `${n} USDT`
    case 'USDC': return `${n} USDC`
    default:     return `$${n}`
  }
}

export type PaceStatus = 'ok' | 'behind' | 'late'

export interface DebtPace {
  daysLeft: number          // días hasta el vencimiento (negativo si ya venció)
  totalDays: number         // días desde la creación hasta el vencimiento
  timePct: number           // % del tiempo transcurrido (0–100): «dónde deberías ir»
  expected: number          // monto que deberías llevar abonado hoy
  status: PaceStatus        // ok = al día · behind = algo atrasado · late = muy atrasado o vencida
  perWeek: number | null    // cuánto abonar por semana para pagar a tiempo
  weeksLeft: number
}

// Ritmo de pago comparado con el tiempo hasta el vencimiento
export function debtPace(
  d: { amount: number; created_at: string; due_date?: string | null },
  paid: number, today: string,
): DebtPace | null {
  if (!d.due_date) return null
  const start = localDateOf(d.created_at)
  const totalDays = Math.max(1, daysBetween(start, d.due_date))
  const elapsed = daysBetween(start, today)
  const timePct = Math.min(100, Math.max(0, Math.round((elapsed / totalDays) * 100)))
  const expected = Math.round(d.amount * (timePct / 100) * 100) / 100
  const pending = Math.max(0, d.amount - paid)
  const daysLeft = daysBetween(today, d.due_date)
  const gap = expected - paid
  let status: PaceStatus = 'ok'
  if (pending > 0.004 && daysLeft < 0) status = 'late'
  else if (gap > d.amount * 0.15) status = 'late'
  else if (gap > 0.004) status = 'behind'
  const weeksLeft = Math.max(1, Math.ceil(Math.max(daysLeft, 0) / 7))
  const perWeek = pending > 0.004 && daysLeft >= 0 ? Math.round((pending / weeksLeft) * 100) / 100 : null
  return { daysLeft, totalDays, timePct, expected, status, perWeek, weeksLeft }
}

export interface DebtReminderRow {
  id: string; name: string; amount: number; currency: string; icon?: string | null
  due_date?: string | null; alert_date?: string | null
}

// Avisos de hoy para una deuda abierta: el día de la alerta y el del vencimiento
export function debtRemindersFor(d: DebtReminderRow, pending: number, today: string):
  { kind: 'alert' | 'due'; title: string; body: string; tag: string; urgent: boolean }[] {
  if (pending <= 0.004) return []
  const out: { kind: 'alert' | 'due'; title: string; body: string; tag: string; urgent: boolean }[] = []
  const falta = `faltan ${fmtMoney(pending, d.currency)}`
  if (d.due_date && d.due_date === today) {
    out.push({
      kind: 'due', urgent: true, tag: `debt-${d.id}-due`,
      title: 'KronoMeta · 💸 Deuda vence hoy',
      body: `${d.icon || '🧾'} "${d.name}" vence hoy · ${falta}`,
    })
  } else if (d.alert_date && d.alert_date === today) {
    out.push({
      kind: 'alert', urgent: false, tag: `debt-${d.id}-alert`,
      title: 'KronoMeta · 🔔 Deuda por vencer',
      body: `${d.icon || '🧾'} "${d.name}" ${d.due_date ? dueLabel(d.due_date, today) : 'tiene aviso hoy'} · ${falta}`,
    })
  }
  return out
}
