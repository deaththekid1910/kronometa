import { createUserClient } from '@/lib/supabaseServer'

// POST /api/push/subscribe   → guarda (o refresca) la suscripción de este dispositivo
// DELETE /api/push/subscribe → la elimina
export async function POST(request: Request) {
  const supabase = await createUserClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 })

  const body = await request.json().catch(() => null)
  const sub = body?.subscription
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
    return Response.json({ error: 'Suscripción inválida' }, { status: 400 })
  }

  const { error } = await supabase.from('push_subscriptions').upsert({
    user_id:      user.id,
    endpoint:     sub.endpoint,
    p256dh:       sub.keys.p256dh,
    auth:         sub.keys.auth,
    timezone:     typeof body.timezone === 'string' && body.timezone ? body.timezone : 'America/Caracas',
    user_agent:   request.headers.get('user-agent')?.slice(0, 300) ?? null,
    last_seen_at: new Date().toISOString(),
  }, { onConflict: 'endpoint' })

  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ ok: true })
}

export async function DELETE(request: Request) {
  const supabase = await createUserClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (body?.endpoint) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', body.endpoint)
  }
  return Response.json({ ok: true })
}
