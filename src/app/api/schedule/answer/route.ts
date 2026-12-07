import { createAdminClient, createUserClient } from '@/lib/supabaseServer'
import { verifyAnswer } from '@/lib/scheduleAnswerToken'

// Registra «¿cumpliste el bloque?» desde los botones Sí/No de la notificación.
// Acepta la firma que viaja en el push del servidor (funciona sin sesión, con la
// app cerrada) o, si no la hay, la sesión del usuario.
export async function POST(request: Request) {
  let body: { b?: string; d?: string; u?: string; s?: string; done?: boolean }
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Solicitud inválida' }, { status: 400 })
  }
  const { b, d, u, s, done } = body
  if (!b || !d || !/^\d{4}-\d{2}-\d{2}$/.test(d) || typeof done !== 'boolean') {
    return Response.json({ error: 'Faltan datos' }, { status: 400 })
  }

  let userId: string | null = null
  let db
  if (u && s && verifyAnswer(u, b, d, s)) {
    userId = u
    db = createAdminClient()
  } else {
    db = await createUserClient()
    const { data: { user } } = await db.auth.getUser()
    userId = user?.id ?? null
  }
  if (!userId) return Response.json({ error: 'No autorizado' }, { status: 401 })

  const { data: block } = await db.from('schedule_blocks').select('id').eq('id', b).eq('user_id', userId).maybeSingle()
  if (!block) return Response.json({ error: 'Bloque no encontrado' }, { status: 404 })

  const { error } = await db.from('schedule_checks').upsert(
    { user_id: userId, block_id: b, date: d, done, source: 'push', answered_at: new Date().toISOString() },
    { onConflict: 'block_id,date' },
  )
  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
}
