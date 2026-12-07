import { createClient } from '@/lib/supabase'
import { localDateKey } from '@/lib/dates'
import { shiftDate } from '@/lib/scheduleAsk'
import { timeToMinutes } from '@/lib/schedule'
import type { ScheduleBlock, ScheduleCheck } from '@/types/schedule'

// ── Aprobación del horario: ¿cumpliste cada bloque? ─────────────────────────

const isMissing = (e: { code?: string; message: string } | null) =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|could not find/i.test(e.message))

export async function loadChecks(userId: string, fromDate: string): Promise<{ checks: ScheduleCheck[]; missing: boolean }> {
  const { data, error } = await createClient().from('schedule_checks').select('*')
    .eq('user_id', userId).gte('date', fromDate).order('date', { ascending: false })
  return { checks: (data || []) as ScheduleCheck[], missing: isMissing(error) }
}

export async function saveCheck(userId: string, blockId: string, date: string, done: boolean) {
  const { data, error } = await createClient().from('schedule_checks').upsert(
    { user_id: userId, block_id: blockId, date, done, source: 'app', answered_at: new Date().toISOString() },
    { onConflict: 'block_id,date' },
  ).select().single()
  return { data: data as ScheduleCheck | null, error }
}

export async function clearCheck(blockId: string, date: string) {
  return createClient().from('schedule_checks').delete().eq('block_id', blockId).eq('date', date)
}

export const checkKey = (blockId: string, date: string) => `${blockId}|${date}`

export type CheckState = 'yes' | 'no' | 'pending' | 'later'

// Día de la semana de una fecha 'YYYY-MM-DD' (0=Domingo)
export const dowOf = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).getDay()
}

// ¿El bloque ya terminó (o empezó, si no tiene fin) para poder preguntar?
export function canAsk(block: ScheduleBlock, date: string, today = localDateKey(), nowMin?: number): boolean {
  if (date < today) return true
  if (date > today) return false
  const now = nowMin ?? (new Date().getHours() * 60 + new Date().getMinutes())
  const start = timeToMinutes(block.start_time)
  if (!block.end_time) return now >= start
  const end = timeToMinutes(block.end_time)
  return end > start ? now >= end : false   // cruza la medianoche: se pregunta mañana
}

// Día desde el que se lleva el seguimiento: la primera respuesta (u hoy si aún
// no hay ninguna). Los días anteriores no cuentan como «sin responder».
export function trackingSince(checks: ScheduleCheck[], today = localDateKey()): string {
  return checks.reduce((min, c) => (c.date < min ? c.date : min), today)
}

// Bloques que tocaban un día: los activos de ese día de la semana creados antes,
// más cualquiera que ya tenga respuesta ese día (aunque luego se pausara).
export function blocksOn(date: string, blocks: ScheduleBlock[], answered: Map<string, ScheduleCheck>, since = ''): ScheduleBlock[] {
  const dow = dowOf(date)
  return blocks
    .filter(b => answered.has(checkKey(b.id, date)) ||
      (date >= since && b.active && b.days_of_week?.includes(dow) && localDateKey(new Date(b.created_at)) <= date))
    .sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time))
}

export interface DayRow {
  date: string
  items: { block: ScheduleBlock; state: CheckState }[]
  yes: number; no: number; pending: number; total: number
  status: 'complete' | 'failed' | 'partial' | 'pending' | 'empty'
}

export function dayRow(date: string, blocks: ScheduleBlock[], map: Map<string, ScheduleCheck>, today = localDateKey(), since = ''): DayRow {
  const items = blocksOn(date, blocks, map, since).map(block => {
    const c = map.get(checkKey(block.id, date))
    const state: CheckState = c ? (c.done ? 'yes' : 'no') : canAsk(block, date, today) ? 'pending' : 'later'
    return { block, state }
  })
  const yes = items.filter(i => i.state === 'yes').length
  const no = items.filter(i => i.state === 'no').length
  const pending = items.filter(i => i.state === 'pending' || i.state === 'later').length
  const total = items.length
  const status: DayRow['status'] = total === 0 ? 'empty'
    : yes === total ? 'complete'
    : no === total ? 'failed'
    : yes + no === 0 ? 'pending' : 'partial'
  return { date, items, yes, no, pending, total, status }
}

export interface ChecksSummary {
  days: DayRow[]              // del más reciente al más antiguo
  yes: number; no: number; pending: number
  pct: number | null          // cumplidos / respondidos
  fullDays: number            // días con todo cumplido
  failedDays: number          // días con al menos un «no»
  streak: number              // días seguidos con todo cumplido
  best: number                // mejor racha del período
  perBlock: { block: ScheduleBlock; yes: number; no: number; pct: number | null }[]
}

export function summarize(blocks: ScheduleBlock[], checks: ScheduleCheck[], nDays: number, today = localDateKey()): ChecksSummary {
  const map = new Map(checks.map(c => [checkKey(c.block_id, c.date), c]))
  const since = trackingSince(checks, today)
  const days: DayRow[] = []
  for (let i = 0; i < nDays; i++) days.push(dayRow(shiftDate(today, -i), blocks, map, today, since))

  const yes = days.reduce((a, d) => a + d.yes, 0)
  const no = days.reduce((a, d) => a + d.no, 0)
  const pending = days.reduce((a, d) => a + d.items.filter(i => i.state === 'pending').length, 0)

  // Racha: días seguidos con todo cumplido. Los días sin bloques no la cortan,
  // y hoy, si aún no se completa, tampoco (se cuenta desde ayer).
  let streak = 0
  for (const [i, d] of days.entries()) {
    if (d.status === 'empty') continue
    if (d.status === 'complete') streak++
    else if (i === 0 && d.no === 0) continue
    else break
  }
  let best = 0, run = 0
  for (const d of [...days].reverse()) {
    if (d.status === 'empty') continue
    if (d.status === 'complete') best = Math.max(best, ++run)
    else run = 0
  }

  const byBlock = new Map<string, { yes: number; no: number }>()
  for (const d of days) for (const it of d.items) {
    const e = byBlock.get(it.block.id) ?? { yes: 0, no: 0 }
    if (it.state === 'yes') e.yes++
    if (it.state === 'no') e.no++
    byBlock.set(it.block.id, e)
  }
  const perBlock = blocks
    .filter(b => byBlock.has(b.id))
    .map(b => { const e = byBlock.get(b.id)!; return { block: b, ...e, pct: e.yes + e.no ? Math.round((e.yes / (e.yes + e.no)) * 100) : null } })
    .sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1))

  return {
    days, yes, no, pending,
    pct: yes + no ? Math.round((yes / (yes + no)) * 100) : null,
    fullDays: days.filter(d => d.status === 'complete').length,
    failedDays: days.filter(d => d.no > 0).length,
    streak, best: Math.max(best, streak), perBlock,
  }
}

export interface WeekRow { start: string; end: string; yes: number; no: number; pending: number; pct: number | null; fullDays: number; days: DayRow[] }

// Agrupa los días por semana (de lunes a domingo)
export function byWeek(days: DayRow[]): WeekRow[] {
  const map = new Map<string, DayRow[]>()
  for (const d of days) {
    const back = (dowOf(d.date) + 6) % 7
    const start = shiftDate(d.date, -back)
    map.set(start, [...(map.get(start) ?? []), d])
  }
  return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([start, ds]) => {
    const yes = ds.reduce((a, d) => a + d.yes, 0)
    const no = ds.reduce((a, d) => a + d.no, 0)
    return {
      start, end: shiftDate(start, 6), yes, no,
      pending: ds.reduce((a, d) => a + d.items.filter(i => i.state === 'pending').length, 0),
      pct: yes + no ? Math.round((yes / (yes + no)) * 100) : null,
      fullDays: ds.filter(d => d.status === 'complete').length,
      days: [...ds].sort((a, b) => a.date.localeCompare(b.date)),
    }
  })
}
