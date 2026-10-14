'use client'

import { localToday, addDaysKey, formatTaskDate } from '@/lib/dailyTasks'
import { CalendarDays } from 'lucide-react'

interface Props {
  value: string                 // 'YYYY-MM-DD'
  onChange: (date: string) => void
  color: string
  allowPast?: boolean           // al editar se permite dejar una fecha pasada
}

// Selector de fecha de una tarea diaria: atajos Hoy / Mañana / Pasado mañana
// y un calendario para cualquier otro día.
export default function TaskDatePicker({ value, onChange, color, allowPast = false }: Props) {
  const today = localToday()
  const quick = [
    { label: 'Hoy',            date: today },
    { label: 'Mañana',         date: addDaysKey(today, 1) },
    { label: 'Pasado mañana',  date: addDaysKey(today, 2) },
  ]
  const isQuick = quick.some(q => q.date === value)

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {quick.map(q => {
          const on = q.date === value
          return (
            <button
              key={q.date} type="button" onClick={() => onChange(q.date)} aria-pressed={on}
              style={{
                padding: '7px 12px', borderRadius: '20px', cursor: 'pointer',
                fontSize: '12px', fontWeight: on ? 600 : 500,
                background: on ? `${color}20` : '#1a1a2e',
                border: `1px solid ${on ? color : 'var(--border)'}`,
                color: on ? color : 'var(--text)',
              }}
            >
              {q.label}
            </button>
          )
        })}
        <label style={{
          display: 'inline-flex', alignItems: 'center', gap: '6px',
          padding: '4px 6px 4px 10px', borderRadius: '20px', cursor: 'pointer',
          background: !isQuick ? `${color}20` : '#1a1a2e',
          border: `1px solid ${!isQuick ? color : 'var(--border)'}`,
        }}>
          <CalendarDays size={13} color={!isQuick ? color : 'var(--muted)'} />
          <input
            type="date"
            value={value}
            min={allowPast ? undefined : today}
            onChange={e => e.target.value && onChange(e.target.value)}
            aria-label="Elegir otra fecha"
            style={{
              background: 'transparent', border: 'none', outline: 'none',
              color: !isQuick ? color : 'var(--muted)', fontSize: '12px',
              colorScheme: 'dark', fontFamily: 'var(--font-sans)', cursor: 'pointer',
            }}
          />
        </label>
      </div>
      <div style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '6px', textTransform: 'capitalize' }}>
        {value === today ? 'Para hoy' : value < today ? `Fecha pasada · ${formatTaskDate(value)}` : formatTaskDate(value)}
      </div>
    </div>
  )
}
