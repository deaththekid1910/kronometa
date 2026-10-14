'use client'

import { useState } from 'react'
import { DailyTask } from '@/types/dailyTask'
import { createClient } from '@/lib/supabase'
import { localToday, addDaysKey, relativeTaskDate } from '@/lib/dailyTasks'
import { playCompleteSound } from '@/lib/notificationSound'
import { DAILY_TASK_XP } from '@/lib/gamification'
import { useXPStore } from '@/store/xpStore'
import { Check, Clock, Pencil, Trash2, RotateCcw, CalendarClock, CalendarDays, ArrowRight, X } from 'lucide-react'
import EditDailyTaskModal from './EditDailyTaskModal'
import { chip, actionBtn } from '@/components/ui/Layout'

interface Props {
  task: DailyTask
  color: string
  overdue?: boolean
  onComplete:   (id: string) => void
  onUncomplete: (id: string) => void
  onUpdate:     (task: DailyTask) => void
  onDelete:     (id: string) => void
}

export default function DailyTaskItem({
  task, color, overdue,
  onComplete, onUncomplete, onUpdate, onDelete,
}: Props) {
  const [loading,    setLoading]    = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const [showEdit,   setShowEdit]   = useState(false)
  const [moving,     setMoving]     = useState(false)    // muestra las opciones para cambiar de fecha
  const { addXP } = useXPStore()
  const done = !!task.completed_at

  async function toggleComplete() {
    if (loading) return
    setLoading(true)
    const supabase = createClient()
    const newVal = done ? null : new Date().toISOString()
    await supabase.from('daily_tasks').update({ completed_at: newVal }).eq('id', task.id)
    if (done) {
      addXP(-DAILY_TASK_XP)
      onUncomplete(task.id)
    } else {
      addXP(DAILY_TASK_XP)
      playCompleteSound()
      onComplete(task.id)
    }
    setLoading(false)
  }

  async function handleDelete() {
    setLoading(true)
    const supabase = createClient()
    await supabase.from('daily_tasks').delete().eq('id', task.id)
    if (done) addXP(-DAILY_TASK_XP) // recupera el XP de una tarea ya completada
    onDelete(task.id)
    setLoading(false)
  }

  // Cambia la tarea de día (p. ej. una que no cumpliste ayer → hoy) sin
  // tener que escribirla otra vez. Conserva título, nota y recordatorio.
  async function moveTo(date: string) {
    if (loading || date === task.task_date) { setMoving(false); return }
    setLoading(true)
    const supabase = createClient()
    const { data, error } = await supabase
      .from('daily_tasks')
      .update({ task_date: date })
      .eq('id', task.id)
      .select()
      .single()
    setLoading(false)
    if (error) return
    setMoving(false)
    onUpdate(data ?? { ...task, task_date: date })
  }

  const today    = localToday()
  const isFuture = !done && task.task_date > today
  const hasMeta  = !!task.reminder_time || done || overdue || isFuture

  return (
    <>
      <div style={{
        borderRadius: 'var(--radius-md)',
        background: done ? `${color}08` : 'var(--surface2)',
        border: `1px solid ${done ? color + '30' : overdue ? '#FFB80033' : 'var(--border)'}`,
        transition: 'all 0.3s ease',
        opacity: done ? 0.8 : 1,
        overflow: 'hidden',
      }}>

        {/* CUERPO: casilla + título y nota */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '14px 16px 12px' }}>
          <button
            onClick={toggleComplete}
            disabled={loading}
            title={done ? 'Desmarcar' : 'Marcar como lista'}
            aria-label={done ? 'Desmarcar tarea' : 'Marcar tarea como lista'}
            style={{
              width: '24px', height: '24px', borderRadius: '50%', flexShrink: 0,
              border: `2px solid ${done ? color : overdue ? '#FFB80088' : 'var(--muted)'}`,
              background: done ? color : 'transparent',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: loading ? 'not-allowed' : 'pointer',
              transition: 'all 0.3s ease',
              boxShadow: done ? `0 0 8px ${color}66` : 'none',
              marginTop: '1px',
            }}
          >
            {done && <Check size={13} color="#0A0E1A" strokeWidth={3} />}
          </button>

          <div style={{ flex: 1, minWidth: 0 }}>
            <span style={{
              fontSize: '14px', fontWeight: 500, display: 'block',
              color: done ? 'var(--muted)' : 'var(--text)',
              textDecoration: done ? 'line-through' : 'none',
              transition: 'all 0.3s',
              lineHeight: 1.4, overflowWrap: 'anywhere',
            }}>
              {task.title}
            </span>

            {task.description && (
              <p style={{ fontSize: '12px', color: 'var(--muted)', margin: '6px 0 0', lineHeight: 1.5, overflowWrap: 'anywhere' }}>
                {task.description}
              </p>
            )}
          </div>
        </div>

        {/* PIE: datos de la tarea a la izquierda, acciones a la derecha */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: '10px', flexWrap: 'wrap',
          padding: '8px 12px 8px 52px',
          borderTop: '1px solid var(--border)',
          background: '#0A0E1A55',
          minHeight: '44px', boxSizing: 'border-box',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
            {task.reminder_time && (
              <span style={chip('#00F5FF')}>
                <Clock size={11} />
                <span style={{ fontFamily: 'var(--font-mono)' }}>{task.reminder_time.slice(0, 5)}</span>
              </span>
            )}
            {overdue && (
              <>
                <span style={chip('#FFB800')}>
                  <CalendarClock size={11} />
                  {relativeTaskDate(task.task_date)}
                </span>
                {!done && (
                  <button onClick={() => moveTo(today)} disabled={loading} title="Mover esta tarea a hoy" style={{
                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                    padding: '4px 11px', borderRadius: '20px', cursor: 'pointer',
                    background: '#FFB800', border: 'none', color: '#0A0E1A',
                    fontSize: '11px', fontWeight: 700, whiteSpace: 'nowrap',
                  }}>
                    {loading ? '...' : <>Pasar a hoy <ArrowRight size={11} /></>}
                  </button>
                )}
              </>
            )}
            {isFuture && (
              <span style={{ ...chip('#B026FF'), textTransform: 'capitalize' }}>
                <CalendarDays size={11} />
                {relativeTaskDate(task.task_date)}
              </span>
            )}
            {done && (
              <span style={{ ...chip(color), fontFamily: 'var(--font-mono)' }}>
                +{DAILY_TASK_XP} XP
              </span>
            )}
            {!hasMeta && (
              <span style={{ fontSize: '11px', color: 'var(--muted)' }}>Sin recordatorio</span>
            )}
          </div>

          {confirmDel ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto' }}>
              <span style={{ fontSize: '12px', color: 'var(--text)' }}>¿Eliminar?</span>
              <button onClick={handleDelete} disabled={loading} style={{
                padding: '6px 14px', borderRadius: 'var(--radius-sm)',
                background: 'var(--red)', border: 'none',
                color: '#fff', fontSize: '12px', cursor: 'pointer', fontWeight: 600,
              }}>
                {loading ? '...' : 'Sí, eliminar'}
              </button>
              <button onClick={() => setConfirmDel(false)} style={{
                padding: '6px 14px', borderRadius: 'var(--radius-sm)',
                background: 'transparent', border: '1px solid var(--border)',
                color: 'var(--muted)', fontSize: '12px', cursor: 'pointer',
              }}>
                No
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto' }}>
              {done && (
                <button onClick={toggleComplete} disabled={loading} title="Desmarcar" aria-label="Desmarcar tarea" style={actionBtn('#FFB800')}>
                  <RotateCcw size={13} />
                </button>
              )}
              {!done && (
                <button onClick={() => setMoving(m => !m)} title="Cambiar fecha" aria-label="Cambiar fecha de la tarea"
                  aria-expanded={moving} style={actionBtn('#B026FF')}>
                  <CalendarDays size={13} />
                </button>
              )}
              <button onClick={() => setShowEdit(true)} title="Editar" aria-label="Editar tarea" style={actionBtn(done ? color : '#00F5FF')}>
                <Pencil size={13} />
              </button>
              <button onClick={() => setConfirmDel(true)} title="Eliminar" aria-label="Eliminar tarea" style={actionBtn('#FF3860')}>
                <Trash2 size={13} />
              </button>
            </div>
          )}
        </div>
        {moving && !done && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap',
            padding: '10px 12px 10px 52px', borderTop: '1px solid var(--border)',
            background: '#B026FF0A',
          }}>
            <span style={{ fontSize: '12px', color: 'var(--text)', fontWeight: 500 }}>Mover a:</span>
            {[
              { label: 'Hoy',    date: today },
              { label: 'Mañana', date: addDaysKey(today, 1) },
              { label: 'Pasado mañana', date: addDaysKey(today, 2) },
            ].filter(o => o.date !== task.task_date).map(o => (
              <button key={o.date} onClick={() => moveTo(o.date)} disabled={loading} style={{
                padding: '6px 12px', borderRadius: '20px', cursor: 'pointer',
                background: '#B026FF18', border: '1px solid #B026FF55', color: '#C77DFF',
                fontSize: '12px', fontWeight: 600,
              }}>
                {o.label}
              </button>
            ))}
            <label style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px',
              padding: '3px 6px 3px 10px', borderRadius: '20px', cursor: 'pointer',
              background: '#1a1a2e', border: '1px solid var(--border)',
            }}>
              <CalendarDays size={12} color="var(--muted)" />
              <input
                type="date" min={today} aria-label="Elegir otra fecha"
                onChange={e => e.target.value && moveTo(e.target.value)}
                style={{
                  background: 'transparent', border: 'none', outline: 'none', color: 'var(--text)',
                  fontSize: '12px', colorScheme: 'dark', fontFamily: 'var(--font-sans)', cursor: 'pointer',
                }}
              />
            </label>
            <button onClick={() => setMoving(false)} aria-label="Cancelar" title="Cancelar" style={{
              marginLeft: 'auto', width: '28px', height: '28px', borderRadius: 'var(--radius-sm)',
              background: 'transparent', border: '1px solid var(--border)', color: 'var(--muted)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
            }}>
              <X size={13} />
            </button>
          </div>
        )}
      </div>

      {/* MODAL EDITAR */}
      {showEdit && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
          backdropFilter: 'blur(4px)', zIndex: 10001,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem',
        }}>
          <EditDailyTaskModal
            task={task}
            color={color}
            onSave={updated => { onUpdate(updated); setShowEdit(false) }}
            onClose={() => setShowEdit(false)}
          />
        </div>
      )}
    </>
  )
}

