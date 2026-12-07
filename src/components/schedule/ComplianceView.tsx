'use client'

import { useMemo, useState } from 'react'
import type { ScheduleBlock, ScheduleCheck } from '@/types/schedule'
import { DAY_NAMES, DAY_SHORT } from '@/lib/schedule'
import { DayRow, byWeek, dowOf, summarize } from '@/lib/scheduleChecks'
import { localDateKey } from '@/lib/dates'
import { Panel, StatRow } from '@/components/ui/Layout'
import { Database, ListChecks, CalendarRange, Trophy, ChevronDown, ChevronUp } from 'lucide-react'
import CheckButtons from './CheckButtons'

const YES = '#00FF88'
const NO  = '#FF3860'
const PEND = '#FFB800'

const STATUS_UI: Record<DayRow['status'], { label: string; color: string }> = {
  complete: { label: 'Todo cumplido',  color: YES },
  failed:   { label: 'Nada cumplido',  color: NO },
  partial:  { label: 'Parcial',        color: PEND },
  pending:  { label: 'Sin responder',  color: '#94A3B8' },
  empty:    { label: 'Sin bloques',    color: '#94A3B8' },
}

const fmtDay = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('es-VE', { day: 'numeric', month: 'short' })
}

function dayTitle(date: string, today: string) {
  if (date === today) return `Hoy · ${fmtDay(date)}`
  const [y, m, d] = today.split('-').map(Number)
  const yest = localDateKey(new Date(y, m - 1, d - 1))
  if (date === yest) return `Ayer · ${fmtDay(date)}`
  return `${DAY_NAMES[dowOf(date)]} · ${fmtDay(date)}`
}

// Barra apilada: cumplidos / no cumplidos / sin responder
function StackBar({ yes, no, pending }: { yes: number; no: number; pending: number }) {
  const total = yes + no + pending
  if (!total) return <div style={{ height: '6px', borderRadius: '4px', background: '#ffffff0d' }} />
  const seg = (n: number, c: string) => n > 0 && <div style={{ width: `${(n / total) * 100}%`, background: c }} />
  return (
    <div style={{ display: 'flex', height: '6px', borderRadius: '4px', overflow: 'hidden', background: '#ffffff0d' }}>
      {seg(yes, YES)}{seg(no, NO)}{seg(pending, '#ffffff22')}
    </div>
  )
}

export default function ComplianceView({ blocks, checks, missing, isMobile, color, onAnswer }: {
  blocks: ScheduleBlock[]
  checks: ScheduleCheck[]
  missing: boolean
  isMobile: boolean
  color: string
  onAnswer: (block: ScheduleBlock, date: string, done: boolean | null) => void
}) {
  const [range, setRange] = useState<7 | 30>(7)
  const [mode,  setMode]  = useState<'day' | 'week'>('day')
  const [open,  setOpen]  = useState<string | null>(localDateKey())
  const today = localDateKey()

  const sum   = useMemo(() => summarize(blocks, checks, range, today), [blocks, checks, range, today])
  const weeks = useMemo(() => byWeek(sum.days), [sum.days])

  if (missing) {
    return (
      <Panel icon={<Database size={14} />} title="Falta preparar la base de datos" color="var(--amber)" isMobile={isMobile}>
        <p style={{ fontSize: '13px', lineHeight: 1.5, margin: 0 }}>
          Copia el contenido de <code>supabase/schedule_checks.sql</code> y ejecútalo en el editor SQL de Supabase. Luego recarga esta página.
        </p>
      </Panel>
    )
  }

  const pill = (active: boolean, onClick: () => void, text: string) => (
    <button type="button" onClick={onClick} aria-pressed={active} style={{
      padding: '5px 12px', borderRadius: '999px', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap',
      fontWeight: active ? 600 : 500, color: active ? color : 'var(--muted)',
      background: active ? `${color}1f` : 'transparent', border: `1px solid ${active ? color + '88' : 'var(--border)'}`,
    }}>{text}</button>
  )

  const dayCard = (d: DayRow) => {
    const ui = STATUS_UI[d.status]
    const expanded = open === d.date
    return (
      <div key={d.date} style={{ borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', background: 'var(--surface2)', overflow: 'hidden' }}>
        <button type="button" onClick={() => setOpen(expanded ? null : d.date)} aria-expanded={expanded} style={{
          width: '100%', display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px',
          background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text)', textAlign: 'left',
        }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
              <span style={{ fontSize: '13px', fontWeight: 600 }}>{dayTitle(d.date, today)}</span>
              <span style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.5px', color: ui.color, border: `1px solid ${ui.color}55`, borderRadius: '999px', padding: '1px 8px' }}>
                {ui.label}
              </span>
              <span style={{ fontSize: '11px', color: 'var(--muted)', fontFamily: 'var(--font-mono)', marginLeft: 'auto' }}>
                {d.total ? `${d.yes}/${d.total}` : '—'}
              </span>
            </div>
            <StackBar yes={d.yes} no={d.no} pending={d.pending} />
          </div>
          {d.total > 0 && (expanded ? <ChevronUp size={15} color="var(--muted)" /> : <ChevronDown size={15} color="var(--muted)" />)}
        </button>
        {expanded && d.total > 0 && (
          <div style={{ borderTop: '1px solid var(--border)', padding: '8px 12px 10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {d.items.map(({ block, state }) => (
              <div key={block.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <div style={{ width: '3px', alignSelf: 'stretch', borderRadius: '3px', background: block.color || color, flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: '140px' }}>
                  <div style={{ fontSize: '13px', fontWeight: 500, overflowWrap: 'anywhere' }}>{block.title}</div>
                  <div style={{ fontSize: '11px', color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
                    {block.start_time.slice(0, 5)}{block.end_time ? `–${block.end_time.slice(0, 5)}` : ''}
                    {state === 'later' && <span style={{ fontFamily: 'inherit' }}> · aún no termina</span>}
                  </div>
                </div>
                <CheckButtons compact label="" state={state} onAnswer={done => onAnswer(block, d.date, done)} />
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? '12px' : '16px' }}>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
        {pill(range === 7, () => setRange(7), 'Últimos 7 días')}
        {pill(range === 30, () => setRange(30), 'Últimos 30 días')}
        <span style={{ width: '1px', height: '20px', background: 'var(--border)', margin: '0 4px' }} />
        {pill(mode === 'day', () => setMode('day'), 'Por día')}
        {pill(mode === 'week', () => setMode('week'), 'Por semana')}
      </div>

      <StatRow isMobile={isMobile} stats={[
        { label: 'Cumplimiento', value: sum.pct == null ? '—' : `${sum.pct}%`, hint: `${sum.yes} sí · ${sum.no} no`, color: sum.pct == null ? 'var(--muted)' : sum.pct >= 70 ? YES : sum.pct >= 40 ? PEND : NO },
        { label: 'Racha actual', value: `${sum.streak} día${sum.streak === 1 ? '' : 's'}`, hint: `Mejor: ${sum.best}`, color: color },
        { label: 'Días completos', value: sum.fullDays, hint: `${sum.failedDays} con algún «no»`, color: 'var(--cyan)' },
        { label: 'Sin responder', value: sum.pending, hint: 'Bloques ya terminados', color: sum.pending ? PEND : 'var(--muted)' },
      ]} />

      {/* Tira de días: un cuadro por día, del más antiguo a hoy */}
      <Panel icon={<CalendarRange size={14} />} title="Mapa de cumplimiento" subtitle="Verde: todo cumplido · Amarillo: parcial · Rojo: nada" color={color} isMobile={isMobile}>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${range === 7 ? 7 : isMobile ? 10 : 15}, minmax(0, 1fr))`, gap: '5px' }}>
          {[...sum.days].reverse().map(d => {
            const c = d.status === 'complete' ? YES : d.status === 'failed' ? NO : d.status === 'partial' ? PEND : '#ffffff10'
            return (
              <button key={d.date} type="button" onClick={() => { setMode('day'); setOpen(d.date) }}
                title={`${dayTitle(d.date, today)} · ${STATUS_UI[d.status].label}${d.total ? ` (${d.yes}/${d.total})` : ''}`}
                aria-label={`${dayTitle(d.date, today)}: ${STATUS_UI[d.status].label}`}
                style={{
                  aspectRatio: range === 7 ? undefined : '1', height: range === 7 ? '44px' : undefined,
                  maxHeight: '44px', borderRadius: '6px', cursor: 'pointer', padding: 0,
                  background: d.status === 'pending' ? 'transparent' : c,
                  border: `1px solid ${d.status === 'pending' ? '#94A3B888' : d.date === today ? 'var(--text)' : 'transparent'}`,
                  opacity: d.status === 'empty' ? 0.5 : 1,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '10px', fontWeight: 600, color: d.status === 'complete' || d.status === 'failed' || d.status === 'partial' ? '#0A0E1A' : 'var(--muted)',
                }}>
                {range === 7 ? DAY_SHORT[dowOf(d.date)] : Number(d.date.slice(8))}
              </button>
            )
          })}
        </div>
      </Panel>

      <div style={{
        display: 'grid', alignItems: 'start', gap: isMobile ? '12px' : '16px',
        gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'minmax(0, 1.6fr) minmax(0, 1fr)',
      }}>
        <Panel icon={<ListChecks size={14} />} title={mode === 'day' ? 'Día por día' : 'Semana por semana'}
          subtitle={mode === 'day' ? 'Toca un día para responder sus bloques' : 'De lunes a domingo'} color={color} isMobile={isMobile}>
          {mode === 'day' ? (
            <div style={{ display: 'grid', gap: '8px' }}>{sum.days.map(dayCard)}</div>
          ) : (
            <div style={{ display: 'grid', gap: '8px' }}>
              {weeks.map(w => (
                <div key={w.start} style={{ borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', background: 'var(--surface2)', padding: '10px 12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 600 }}>{fmtDay(w.start)} – {fmtDay(w.end)}</span>
                    <span style={{ fontSize: '12px', fontFamily: 'var(--font-mono)', marginLeft: 'auto', color: w.pct == null ? 'var(--muted)' : w.pct >= 70 ? YES : w.pct >= 40 ? PEND : NO }}>
                      {w.pct == null ? '—' : `${w.pct}%`}
                    </span>
                  </div>
                  <StackBar yes={w.yes} no={w.no} pending={w.pending} />
                  <div style={{ display: 'flex', gap: '4px', marginTop: '8px' }}>
                    {w.days.map(d => {
                      const c = d.status === 'complete' ? YES : d.status === 'failed' ? NO : d.status === 'partial' ? PEND : '#ffffff10'
                      return (
                        <button key={d.date} type="button" onClick={() => { setMode('day'); setOpen(d.date) }} title={`${dayTitle(d.date, today)} · ${STATUS_UI[d.status].label}`}
                          style={{ flex: 1, padding: '4px 0', borderRadius: '5px', fontSize: '10px', cursor: 'pointer', border: 'none',
                            background: d.status === 'pending' || d.status === 'empty' ? '#ffffff0a' : `${c}33`, color: d.status === 'pending' || d.status === 'empty' ? 'var(--muted)' : c }}>
                          {DAY_SHORT[dowOf(d.date)]}
                        </button>
                      )
                    })}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '6px' }}>
                    {w.yes} sí · {w.no} no · {w.fullDays} día{w.fullDays === 1 ? '' : 's'} completo{w.fullDays === 1 ? '' : 's'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel icon={<Trophy size={14} />} title="Por bloque" subtitle="Qué cumples más y qué menos" color="var(--amber)" isMobile={isMobile}>
          {sum.perBlock.length === 0 ? (
            <p style={{ fontSize: '12px', color: 'var(--muted)', margin: 0 }}>Aún no hay bloques en este período.</p>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {sum.perBlock.map(p => (
                <div key={p.block.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '12px', marginBottom: '4px' }}>
                    <span style={{ overflowWrap: 'anywhere' }}>{p.block.title}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', color: p.pct == null ? 'var(--muted)' : p.pct >= 70 ? YES : p.pct >= 40 ? PEND : NO, flexShrink: 0 }}>
                      {p.pct == null ? 'sin datos' : `${p.pct}%`}
                    </span>
                  </div>
                  <StackBar yes={p.yes} no={p.no} pending={0} />
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}
