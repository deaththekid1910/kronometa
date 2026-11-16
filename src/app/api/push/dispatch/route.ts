import { createAdminClient } from '@/lib/supabaseServer'
import { dispatchDueReminders } from '@/lib/pushReminders'

// Lo llama pg_cron (Supabase) cada minuto con: Authorization: Bearer <CRON_SECRET>
async function handle(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }
  try {
    const result = await dispatchDueReminders(createAdminClient())
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}

export const GET  = handle
export const POST = handle
