import { createUserClient } from '@/lib/supabaseServer'
import { sendPushToUser } from '@/lib/pushServer'

// POST /api/push/test → envía un push de prueba a todos los dispositivos del usuario
export async function POST() {
  const supabase = await createUserClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 })
  try {
    const r = await sendPushToUser(supabase, user.id, {
      title: 'KronoMeta · 🔔 Prueba',
      body:  'Las notificaciones push funcionan, incluso con la app cerrada.',
      tag:   'kronometa-test',
      url:   '/settings',
    })
    return Response.json(r)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
