// Pregunta «¿cumpliste este bloque?» que viaja en las notificaciones del
// Horario. Sin dependencias: lo usan el servidor (push) y el navegador.

export interface AskData {
  b: string          // id del bloque
  d: string          // día local del bloque 'YYYY-MM-DD'
  t?: string         // título del bloque (para la confirmación)
  u?: string         // id del usuario (solo push del servidor)
  s?: string         // firma (solo push del servidor)
}

export const ASK_ACTIONS = [
  { action: 'yes', title: '✅ Sí' },
  { action: 'no',  title: '❌ No' },
]

// Suma días a una fecha 'YYYY-MM-DD' sin depender de la zona horaria
export function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + days))
  return t.toISOString().slice(0, 10)
}

const mins = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return (h || 0) * 60 + (m || 0) }

// Día por el que pregunta una notificación, o null si esa notificación no pregunta.
// Se pregunta al TERMINAR el bloque; si no tiene hora de fin, al INICIAR.
// Un bloque que cruza la medianoche (22:00 → 06:00) pertenece al día en que empezó.
export function askDateFor(
  block: { start_time: string; end_time?: string | null },
  kind: 'start' | 'end',
  today: string,
): string | null {
  const start = (block.start_time || '').slice(0, 5)
  const end   = (block.end_time || '').slice(0, 5)
  if (kind === 'end' && end) return mins(end) <= mins(start) ? shiftDate(today, -1) : today
  if (kind === 'start' && !end) return today
  return null
}

export const askUrl = (blockId: string, date: string) =>
  `/schedule?ask=${encodeURIComponent(blockId)}&date=${encodeURIComponent(date)}`
