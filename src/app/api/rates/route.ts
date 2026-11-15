import { getRates } from '@/lib/rates'

// GET /api/rates          → tasas (caché de 5 min en el servidor)
// GET /api/rates?force=1  → vuelve a consultar BCV y Binance
export async function GET(request: Request) {
  const force = new URL(request.url).searchParams.get('force') === '1'
  try {
    const data = await getRates(force)
    return Response.json(data, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json({ error: 'No se pudieron consultar las tasas' }, { status: 502 })
  }
}
