import { createHmac, timingSafeEqual } from 'crypto'

// Firma de las respuestas Sí/No que llegan desde la notificación push: así el
// service worker puede registrar la respuesta sin abrir la app ni tener sesión.

function secret(): string {
  const s = process.env.SCHEDULE_ANSWER_SECRET || process.env.CRON_SECRET
  if (!s) throw new Error('Falta SCHEDULE_ANSWER_SECRET o CRON_SECRET')
  return s
}

export function signAnswer(userId: string, blockId: string, date: string): string {
  return createHmac('sha256', secret()).update(`${userId}.${blockId}.${date}`).digest('base64url')
}

export function verifyAnswer(userId: string, blockId: string, date: string, sig: string): boolean {
  try {
    const a = Buffer.from(signAnswer(userId, blockId, date))
    const b = Buffer.from(sig || '')
    return a.length === b.length && timingSafeEqual(a, b)
  } catch {
    return false
  }
}
