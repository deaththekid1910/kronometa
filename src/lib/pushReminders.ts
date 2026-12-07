import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchNotifications } from '@/lib/notifications'
import { sendPushToUser, type PushPayload } from '@/lib/pushServer'
import { ASK_ACTIONS, askDateFor, askUrl } from '@/lib/scheduleAsk'
import { signAnswer } from '@/lib/scheduleAnswerToken'
import { DEBT_REMINDER_TIME, DEBTS_URL, debtRemindersFor } from '@/lib/debtSchedule'

// Lo llama el programador (pg_cron) cada minuto. Replica en el servidor las
// mismas alarmas que PushNotificationSetup dispara con la app abierta, pero
// usando la zona horaria de cada dispositivo — el servidor corre en UTC.

const DEFAULT_TZ = 'America/Caracas'
// Ventana de disparo: hasta 3 min después de la hora (nunca antes), por si el
// cron se retrasa. push_sent_log garantiza que solo se envíe una vez.
const WINDOW_MIN = 3

interface LocalNow {
  date: string   // YYYY-MM-DD local
  mins: number   // minutos desde medianoche local
  dow:  number   // 0=Domingo … 6=Sábado
}

function localNow(tz: string): LocalNow {
  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
    }).formatToParts(new Date())
  } catch {
    return localNow(DEFAULT_TZ)
  }
  const get = (t: string) => parts.find(p => p.type === t)?.value ?? ''
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    mins: Number(get('hour')) * 60 + Number(get('minute')),
    dow:  days.indexOf(get('weekday')),
  }
}

function isDue(hhmm: string | null | undefined, now: LocalNow): boolean {
  const t = (hhmm || '').slice(0, 5)
  if (!/^\d{2}:\d{2}$/.test(t)) return false
  const [h, m] = t.split(':').map(Number)
  const diff = now.mins - (h * 60 + m)
  return diff >= 0 && diff <= WINDOW_MIN
}

// Reserva el envío; devuelve false si ya se había enviado.
async function claim(db: SupabaseClient, key: string): Promise<boolean> {
  const { error } = await db.from('push_sent_log').insert({ key })
  return !error
}

async function processUser(db: SupabaseClient, userId: string, tz: string): Promise<number> {
  const now = localNow(tz)
  const out: { key: string; payload: PushPayload }[] = []

  const { data: config } = await db
    .from('notification_settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()

  if (config && config.enabled === false) return 0

  // ── 1. Recordatorio diario (resumen) ──
  if (config?.daily_reminder) {
    let times: { time: string }[] = []
    try {
      const raw: string | null = config.daily_reminder_time
      if (raw && raw.startsWith('[')) times = JSON.parse(raw)
      else if (raw) times = [{ time: raw.slice(0, 5) }]
    } catch {
      times = [{ time: '09:00' }]
    }
    const hit = times.find(t => isDue(t.time, now))
    if (hit) {
      const notifs = await fetchNotifications(userId, config.deadline_days_before || 3, db)
      const filtered = notifs.filter(n => {
        if (n.type === 'overdue' || n.type === 'due_today' || n.type === 'due_soon') return config.deadline_alerts
        if (n.icon === '🔄') return config.recurring_reminders
        return true
      })
      if (filtered.length > 0) {
        const urgent = filtered.filter(n => n.type === 'overdue' || n.type === 'due_today')
        const title = urgent.length > 0
          ? `⚠️ ${urgent.length} alerta${urgent.length > 1 ? 's' : ''} urgente${urgent.length > 1 ? 's' : ''}`
          : `📅 Tienes ${filtered.length} recordatorio${filtered.length > 1 ? 's' : ''} hoy`
        out.push({
          key: `daily:${hit.time.slice(0, 5)}`,
          payload: {
            title: `KronoMeta · ${title}`,
            body:  filtered.slice(0, 3).map(n => `${n.icon} ${n.title}: ${n.message}`).join('\n'),
            tag:   'kronometa-daily',
            url:   '/dashboard',
            urgent: urgent.length > 0,
          },
        })
      }
    }
  }

  // ── 2. Tareas recurrentes ──
  if (!config || config.recurring_reminders !== false) {
    const { data } = await db
      .from('recurring_tasks')
      .select('id, title, notification_times, goal_id')
      .eq('user_id', userId)
      .eq('archived', false)
      .gte('deadline', now.date)
    for (const rt of data || []) {
      const times: string[] = Array.isArray(rt.notification_times) && rt.notification_times.length > 0
        ? rt.notification_times : ['09:00']
      const t = times.find(x => isDue(x, now))
      if (t) out.push({
        key: `rt:${rt.id}:${t.slice(0, 5)}`,
        payload: {
          title: 'KronoMeta · 🔄 Tarea recurrente',
          body:  `"${rt.title}" · pendiente de hoy`,
          tag:   `rt-${rt.id}-${t.slice(0, 5)}`,
          url:   `/goals/${rt.goal_id}`,
        },
      })
    }
  }

  // ── 3. Tareas diarias con hora ──
  {
    const { data } = await db
      .from('daily_tasks')
      .select('id, title, reminder_time')
      .eq('user_id', userId)
      .eq('task_date', now.date)
      .is('completed_at', null)
      .not('reminder_time', 'is', null)
    for (const dt of data || []) {
      if (!isDue(dt.reminder_time, now)) continue
      const t = dt.reminder_time.slice(0, 5)
      out.push({
        key: `dt:${dt.id}:${t}`,
        payload: {
          title: 'KronoMeta · ✅ Tarea diaria',
          body:  `"${dt.title}" · es hora`,
          tag:   `dt-${dt.id}-${t}`,
          url:   '/daily',
        },
      })
    }
  }

  // ── 4. Hábitos (omite los ya marcados hoy) ──
  if (!config || config.habit_reminders !== false) {
    const { data: habits } = await db
      .from('goals')
      .select('id, title, reminder_time')
      .eq('user_id', userId)
      .eq('type', 'habit')
      .eq('archived', false)
      .not('reminder_time', 'is', null)
    const dueHabits = (habits || []).filter(h => isDue(h.reminder_time, now))
    if (dueHabits.length > 0) {
      const { data: done } = await db
        .from('habit_logs')
        .select('goal_id')
        .in('goal_id', dueHabits.map(h => h.id))
        .eq('logged_date', now.date)
      const doneIds = new Set((done || []).map(l => l.goal_id))
      for (const h of dueHabits) {
        if (doneIds.has(h.id)) continue
        const t = h.reminder_time.slice(0, 5)
        out.push({
          key: `hab:${h.id}:${t}`,
          payload: {
            title: 'KronoMeta · ↺ Hábito',
            body:  `"${h.title}" · es hora`,
            tag:   `hab-${h.id}-${t}`,
            url:   `/habits/${h.id}`,
          },
        })
      }
    }
  }

  // ── 5. Horario: inicio y fin de bloques de hoy ──
  // La notificación que pregunta «¿lo cumpliste?» lleva botones Sí/No firmados.
  const withAsk = (p: PushPayload, sb: { id: string; title: string; start_time: string; end_time?: string | null }, kind: 'start' | 'end'): PushPayload => {
    const d = askDateFor(sb, kind, now.date)
    if (!d) return p
    let s: string
    try { s = signAnswer(userId, sb.id, d) } catch { return { ...p, url: askUrl(sb.id, d) } }
    return {
      ...p,
      body: `${p.body}
¿Lo cumpliste?`,
      url: askUrl(sb.id, d),
      actions: ASK_ACTIONS,
      ask: { b: sb.id, d, t: sb.title, u: userId, s },
    }
  }
  {
    const { data } = await db
      .from('schedule_blocks')
      .select('id, title, start_time, end_time')
      .eq('user_id', userId)
      .eq('active', true)
      .eq('notify', true)
      .contains('days_of_week', [now.dow])
    for (const sb of data || []) {
      if (isDue(sb.start_time, now)) {
        const t = sb.start_time.slice(0, 5)
        out.push({
          key: `sb:${sb.id}:start:${t}`,
          payload: withAsk({
            title: 'KronoMeta · ⏰ Horario',
            body:  `"${sb.title}" · es hora de iniciar`,
            tag:   `sb-${sb.id}-start-${t}`,
            url:   '/schedule',
            urgent: true,
          }, sb, 'start'),
        })
      }
      if (isDue(sb.end_time, now)) {
        const t = sb.end_time.slice(0, 5)
        out.push({
          key: `sb:${sb.id}:end:${t}`,
          payload: withAsk({
            title: 'KronoMeta · 🏁 Horario',
            body:  `"${sb.title}" · hora de terminar`,
            tag:   `sb-${sb.id}-end-${t}`,
            url:   '/schedule',
          }, sb, 'end'),
        })
      }
    }
  }

  // ── 6. Deudas: aviso el día de la alerta y el día del vencimiento ──
  // Solo deudas abiertas con saldo pendiente. Si aún no existen las columnas
  // due_date/alert_date (finance_debts_v2.sql), la consulta falla y se omite.
  if ((!config || config.deadline_alerts !== false) && isDue(DEBT_REMINDER_TIME, now)) {
    const { data: debts, error } = await db
      .from('finance_debts')
      .select('id, name, amount, currency, icon, due_date, alert_date')
      .eq('user_id', userId)
      .eq('status', 'open')
      .or(`due_date.eq.${now.date},alert_date.eq.${now.date}`)
    if (!error && debts && debts.length > 0) {
      const { data: pays } = await db
        .from('finance_debt_payments')
        .select('debt_id, amount')
        .in('debt_id', debts.map(d => d.id))
      for (const d of debts) {
        const paid = (pays || []).filter(p => p.debt_id === d.id).reduce((a, p) => a + Number(p.amount), 0)
        const pending = Math.round((Number(d.amount) - paid) * 100) / 100
        for (const r of debtRemindersFor({ ...d, amount: Number(d.amount) }, pending, now.date)) {
          out.push({
            key: `debt:${d.id}:${r.kind}`,
            payload: { title: r.title, body: r.body, tag: r.tag, url: DEBTS_URL, urgent: r.urgent },
          })
        }
      }
    }
  }

  let sent = 0
  for (const item of out) {
    if (!(await claim(db, `${userId}:${now.date}:${item.key}`))) continue
    const r = await sendPushToUser(db, userId, item.payload)
    sent += r.sent
  }
  return sent
}

export async function dispatchDueReminders(db: SupabaseClient) {
  const { data: subs, error } = await db
    .from('push_subscriptions')
    .select('user_id, timezone')
    .order('last_seen_at', { ascending: false })
  if (error) throw error

  // Una zona horaria por usuario (la del dispositivo más reciente basta).
  const users = new Map<string, string>()
  for (const s of subs || []) if (!users.has(s.user_id)) users.set(s.user_id, s.timezone || DEFAULT_TZ)

  let sent = 0
  for (const [userId, tz] of users) {
    try {
      sent += await processUser(db, userId, tz)
    } catch (e) {
      console.error('push dispatch error', userId, e)
    }
  }

  // Limpieza del registro de envíos (> 3 días)
  if (new Date().getUTCMinutes() === 0) {
    await db.from('push_sent_log').delete().lt('sent_at', new Date(Date.now() - 3 * 864e5).toISOString())
  }

  return { users: users.size, sent }
}
