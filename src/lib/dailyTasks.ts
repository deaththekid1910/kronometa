// Fecha "de hoy" según la zona horaria local del usuario (no UTC).
// Las tareas diarias se agrupan por este valor.
export function localToday(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

// Zona horaria del sistema (IANA), p.ej. 'America/Caracas'
export function localTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Caracas'
  } catch {
    return 'America/Caracas'
  }
}

// Etiqueta legible de una fecha 'YYYY-MM-DD' (atrasos en la sección incompletas)
export function formatTaskDate(date: string): string {
  return new Date(date + 'T12:00:00').toLocaleDateString('es-VE', {
    weekday: 'short', day: 'numeric', month: 'short',
  })
}

// Suma `days` días a una fecha 'YYYY-MM-DD' (en hora local)
export function addDaysKey(date: string, days: number): string {
  const d = new Date(date + 'T12:00:00')
  d.setDate(d.getDate() + days)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

// "Hoy", "Mañana", "Ayer" o la fecha corta ("lun, 20 oct")
export function relativeTaskDate(date: string): string {
  const today = localToday()
  if (date === today) return 'Hoy'
  if (date === addDaysKey(today, 1)) return 'Mañana'
  if (date === addDaysKey(today, -1)) return 'Ayer'
  return formatTaskDate(date)
}
