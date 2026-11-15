// Fuentes de tasas de cambio (solo servidor: el navegador no puede llamarlas
// directamente por CORS). Todas devuelven Bs por 1 unidad o null si fallan.
import https from 'node:https'
import type { RatesPayload } from '@/types/finance'

const TIMEOUT_MS = 8000
const CACHE_MS   = 5 * 60 * 1000          // 5 minutos

async function fetchWithTimeout(url: string, init: RequestInit = {}) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    return await fetch(url, { ...init, signal: ctrl.signal, cache: 'no-store' })
  } finally {
    clearTimeout(t)
  }
}

const valid = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0

// ── BCV ─────────────────────────────────────────────────────────────────────

interface BcvRates { usd: number | null; eur: number | null; date: string | null }

// Principal: DolarApi (publica la tasa oficial del BCV)
async function bcvFromDolarApi(): Promise<BcvRates> {
  const [usdRes, eurRes] = await Promise.all([
    fetchWithTimeout('https://ve.dolarapi.com/v1/dolares/oficial'),
    fetchWithTimeout('https://ve.dolarapi.com/v1/euros/oficial'),
  ])
  const usd = usdRes.ok ? await usdRes.json() : null
  const eur = eurRes.ok ? await eurRes.json() : null
  return {
    usd:  valid(usd?.promedio) ? usd.promedio : null,
    eur:  valid(eur?.promedio) ? eur.promedio : null,
    date: usd?.fechaActualizacion ?? eur?.fechaActualizacion ?? null,
  }
}

// Respaldo: la página del BCV ("1.010,56078251" → 1010.56078251)
function parseVeNumber(s: string): number | null {
  const n = parseFloat(s.trim().replace(/\./g, '').replace(',', '.'))
  return valid(n) ? n : null
}

// El sitio del BCV publica una cadena de certificados incompleta y fetch() lo
// rechaza; como es solo un respaldo de lectura, se pide sin verificarla.
function getInsecure(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { rejectUnauthorized: false, headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: TIMEOUT_MS }, res => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', c => { body += c })
      res.on('end', () => resolve(body))
    })
    req.on('timeout', () => req.destroy(new Error('timeout')))
    req.on('error', reject)
  })
}

async function bcvFromWebsite(): Promise<BcvRates> {
  const html = (await getInsecure('https://www.bcv.org.ve/')).replace(/\s+/g, ' ')
  const pick = (id: string) => {
    const m = html.match(new RegExp(`id="${id}".*?<strong[^>]*>\\s*([\\d.,]+)\\s*</strong>`))
    return m ? parseVeNumber(m[1]) : null
  }
  const dateM = html.match(/Fecha Valor:.*?content="([^"]+)"/)
  return { usd: pick('dolar'), eur: pick('euro'), date: dateM?.[1] ?? null }
}

async function getBcv(): Promise<BcvRates> {
  try {
    const r = await bcvFromDolarApi()
    if (r.usd && r.eur) return r
    const w = await bcvFromWebsite().catch(() => null)
    return { usd: r.usd ?? w?.usd ?? null, eur: r.eur ?? w?.eur ?? null, date: r.date ?? w?.date ?? null }
  } catch {
    return bcvFromWebsite().catch(() => ({ usd: null, eur: null, date: null }))
  }
}

// ── Binance P2P (USDT/VES) ──────────────────────────────────────────────────

// BUY = lo que pagas por 1 USDT · SELL = lo que te dan por 1 USDT
async function binanceSide(tradeType: 'BUY' | 'SELL'): Promise<number | null> {
  const res = await fetchWithTimeout('https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ asset: 'USDT', fiat: 'VES', tradeType, page: 1, rows: 10, payTypes: [], publisherType: null }),
  })
  if (!res.ok) return null
  const json = await res.json()
  const prices: number[] = (json?.data || [])
    .map((d: { adv?: { price?: string } }) => parseFloat(d.adv?.price ?? ''))
    .filter(valid)
  if (!prices.length) return null
  return prices.reduce((a, b) => a + b, 0) / prices.length
}

async function getBinance() {
  const [buy, sell] = await Promise.all([
    binanceSide('BUY').catch(() => null),
    binanceSide('SELL').catch(() => null),
  ])
  const avg = buy && sell ? (buy + sell) / 2 : buy ?? sell ?? null
  return { buy, sell, avg }
}

// ── Caché en memoria con "último valor bueno" ───────────────────────────────

let cached: { at: number; data: RatesPayload } | null = null
let lastGood: RatesPayload | null = null
let inflight: Promise<RatesPayload> | null = null

async function refresh(): Promise<RatesPayload> {
  const [bcv, binance] = await Promise.all([getBcv(), getBinance()])
  const bcvOk = !!(bcv.usd && bcv.eur)
  const binOk = !!binance.avg

  const data: RatesPayload = {
    bcv_usd:  bcv.usd ?? lastGood?.bcv_usd ?? null,
    bcv_eur:  bcv.eur ?? lastGood?.bcv_eur ?? null,
    bcv_date: bcv.date ?? lastGood?.bcv_date ?? null,
    binance:  binOk ? binance : lastGood?.binance ?? binance,
    updated_at: new Date().toISOString(),
    stale: { bcv: !bcvOk, binance: !binOk },
  }
  if (bcvOk || binOk) lastGood = data
  cached = { at: Date.now(), data }
  return data
}

export async function getRates(force = false): Promise<RatesPayload> {
  if (!force && cached && Date.now() - cached.at < CACHE_MS) return cached.data
  if (!inflight) inflight = refresh().finally(() => { inflight = null })
  return inflight
}
