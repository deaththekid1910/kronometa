import * as webpush from 'web-push'
import type { SupabaseClient } from '@supabase/supabase-js'

export interface PushPayload {
  title: string
  body:  string
  url?:  string
  tag?:  string
  urgent?: boolean
  // Botones de acción (Sí/No del Horario) y datos para responder sin abrir la app
  actions?: { action: string; title: string }[]
  ask?: { b: string; d: string; t?: string; u?: string; s?: string }
}

interface SubRow {
  id:       string
  endpoint: string
  p256dh:   string
  auth:     string
}

let configured = false
function ensureConfigured() {
  if (configured) return
  const pub  = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const priv = process.env.VAPID_PRIVATE_KEY
  if (!pub || !priv) throw new Error('Faltan NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY')
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:notificaciones@kronometa.app',
    pub,
    priv,
  )
  configured = true
}

// Envía un push a todos los dispositivos del usuario. Borra las suscripciones
// caducadas (404/410: el usuario desinstaló la app o revocó el permiso).
export async function sendPushToUser(
  db: SupabaseClient,
  userId: string,
  payload: PushPayload,
): Promise<{ sent: number; failed: number }> {
  ensureConfigured()
  const { data: subs } = await db
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', userId)

  let sent = 0
  let failed = 0
  const dead: string[] = []

  await Promise.all((subs as SubRow[] | null ?? []).map(async (s) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { TTL: 60 * 60, urgency: payload.urgent ? 'high' : 'normal' },
      )
      sent++
    } catch (err: unknown) {
      failed++
      const code = (err as { statusCode?: number }).statusCode
      if (code === 404 || code === 410) dead.push(s.id)
    }
  }))

  if (dead.length > 0) {
    await db.from('push_subscriptions').delete().in('id', dead)
  }
  return { sent, failed }
}
