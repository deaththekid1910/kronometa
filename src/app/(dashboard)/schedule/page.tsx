'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useBreakpoint } from '@/hooks/useBreakpoint'
import { ScheduleBlock, ScheduleCheck } from '@/types/schedule'
import {
  DAY_NAMES, WEEK_ORDER, localDayOfWeek, sortByStart, blockStatus, timeToMinutes, nowMinutes,
} from '@/lib/schedule'
import ScheduleBlockItem from '@/components/schedule/ScheduleBlockItem'
import AddScheduleBlockModal from '@/components/schedule/AddScheduleBlockModal'
import CheckButtons from '@/components/schedule/CheckButtons'
import ComplianceView from '@/components/schedule/ComplianceView'
import { loadChecks, saveCheck, clearCheck, checkKey, canAsk, dayRow, trackingSince } from '@/lib/scheduleChecks'
import { shiftDate } from '@/lib/scheduleAsk'
import { localDateKey } from '@/lib/dates'
import Button from '@/components/ui/Button'
import { Panel, PanelAction, TabBar, StatRow, PageHeader, PageShell, ModalBackdrop } from '@/components/ui/Layout'
import { CalendarClock, Plus, Sun, CalendarDays, Radio, PauseCircle, ListChecks, HelpCircle, Check, X } from 'lucide-react'

const ACCENT = '#B026FF'

type View = 'today' | 'week' | 'stats'
const VIEW_KEY = 'kronometa.schedule.view'

const fetchChecks = (uid: string) => loadChecks(uid, shiftDate(localDateKey(), -62))

// Duración de un bloque en minutos (sin hora de fin = 1 hora, como en alarmas)
function blockMinutes(b: ScheduleBlock): number {
  const start = timeToMinutes(b.start_time)
  let end = b.end_time ? timeToMinutes(b.end_time) : start + 60
  if (end <= start) end += 24 * 60
  return end - start
}

function fmtMinutes(min: number): string {
  const h = Math.floor(min / 60), m = min % 60
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`
}

export default function SchedulePage() {
  const [blocks,   setBlocks]   = useState<ScheduleBlock[]>([])
  const [userId,   setUserId]   = useState('')
  const [loading,  setLoading]  = useState(true)
  const [view,     setView]     = useState<View>('today')
  const [showAdd,  setShowAdd]  = useState(false)
  const [addDay,   setAddDay]   = useState<number | undefined>(undefined)
  const [checks,   setChecks]   = useState<ScheduleCheck[]>([])
  const [checksMissing, setChecksMissing] = useState(false)
  const [ask,      setAsk]      = useState<{ blockId: string; date: string } | null>(null)
  const [toast,    setToast]    = useState('')

  const today    = localDayOfWeek()
  const bp       = useBreakpoint()
  const isMobile = bp === 'mobile'
  const isDesktop = bp === 'desktop'

  useEffect(() => {
    try {
      const saved = localStorage.getItem(VIEW_KEY)
      if (saved === 'today' || saved === 'week' || saved === 'stats') setView(saved)
      // Llegó desde una notificación: abre la pregunta «¿lo cumpliste?»
      const q = new URLSearchParams(window.location.search)
      const qb = q.get('ask'), qd = q.get('date')
      if (qb && qd && /^\d{4}-\d{2}-\d{2}$/.test(qd)) setAsk({ blockId: qb, date: qd })
    } catch {}
    loadBlocks()
  }, [])

  function selectView(v: View) {
    setView(v)
    try { localStorage.setItem(VIEW_KEY, v) } catch {}
  }

  async function loadBlocks() {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setLoading(false); return }
    setUserId(user.id)

    const { data } = await supabase
      .from('schedule_blocks')
      .select('*')
      .eq('user_id', user.id)
      .order('start_time', { ascending: true })

    if (data) setBlocks(data)
    setLoading(false)
  }

  // Respuestas de los últimos ~2 meses (para el resumen de 30 días y las semanas).
  // Se recargan al volver a la app y cuando se responde desde la notificación.
  useEffect(() => {
    if (!userId) return
    const reload = () => fetchChecks(userId).then(r => { setChecks(r.checks); setChecksMissing(r.missing) })
    reload()
    const onMsg = (e: MessageEvent) => { if (e.data?.type === 'schedule-answer') reload() }
    const onVisible = () => { if (document.visibilityState === 'visible') reload() }
    const sw = 'serviceWorker' in navigator ? navigator.serviceWorker : null
    sw?.addEventListener('message', onMsg)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      sw?.removeEventListener('message', onMsg)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId])

  const checkMap = useMemo(() => new Map(checks.map(c => [checkKey(c.block_id, c.date), c])), [checks])

  function flashToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  // Guarda (o quita, con null) la respuesta de un bloque en un día
  async function handleAnswer(block: ScheduleBlock, date: string, done: boolean | null) {
    const key = checkKey(block.id, date)
    const prev = checks
    if (done === null) {
      setChecks(cs => cs.filter(c => checkKey(c.block_id, c.date) !== key))
      const { error } = await clearCheck(block.id, date)
      if (error) { setChecks(prev); flashToast('No se pudo quitar la respuesta.') }
      return
    }
    const optimistic: ScheduleCheck = {
      id: checkMap.get(key)?.id ?? `tmp-${key}`, user_id: userId, block_id: block.id, date, done,
      source: 'app', answered_at: new Date().toISOString(),
    }
    setChecks(cs => [optimistic, ...cs.filter(c => checkKey(c.block_id, c.date) !== key)])
    const { data, error } = await saveCheck(userId, block.id, date, done)
    if (error || !data) {
      setChecks(prev)
      flashToast(checksMissing ? 'Falta ejecutar supabase/schedule_checks.sql en Supabase.' : 'No se pudo guardar la respuesta.')
      return
    }
    setChecks(cs => [data, ...cs.filter(c => checkKey(c.block_id, c.date) !== key)])
    flashToast(done ? `✅ "${block.title}" cumplido` : `❌ "${block.title}" no cumplido`)
  }

  const stateOf = (blockId: string, date: string) => {
    const c = checkMap.get(checkKey(blockId, date))
    return c ? (c.done ? 'yes' as const : 'no' as const) : 'pending' as const
  }

  // ── Handlers ──
  function handleAdd(b: ScheduleBlock)    { setBlocks(prev => [...prev, b]) }
  function handleUpdate(b: ScheduleBlock) { setBlocks(prev => prev.map(x => x.id === b.id ? b : x)) }
  function handleDelete(id: string)       { setBlocks(prev => prev.filter(x => x.id !== id)) }

  function closeAsk() {
    setAsk(null)
    // Quita ?ask= de la dirección para que no vuelva a abrirse al recargar
    try { window.history.replaceState(null, '', '/schedule') } catch {}
  }

  function openAdd(day?: number) {
    setAddDay(day)
    setShowAdd(true)
  }

  // ── Derivados ──
  const blocksForDay = (day: number) =>
    sortByStart(blocks.filter(b => b.days_of_week?.includes(day)))

  const todayAll      = blocksForDay(today)
  const todayBlocks   = todayAll.filter(b => b.active)
  const todayPaused   = todayAll.filter(b => !b.active)
  const nowBlock      = todayBlocks.find(b => blockStatus(b) === 'now')
  const nextBlock     = todayBlocks.find(b => blockStatus(b) === 'upcoming')
  const todayUpcoming = todayBlocks.filter(b => blockStatus(b) !== 'past').length
  const todayMinutes  = todayBlocks.reduce((a, b) => a + blockMinutes(b), 0)
  const minsToNext    = nextBlock ? timeToMinutes(nextBlock.start_time) - nowMinutes() : 0

  const itemProps = { onUpdate: handleUpdate, onDelete: handleDelete }

  // Bloques ya terminados de hoy y de ayer que aún no tienen respuesta
  const todayKey = localDateKey()
  const toAnswer = useMemo(() => {
    const out: { block: ScheduleBlock; date: string }[] = []
    if (checksMissing) return out
    const since = trackingSince(checks, todayKey)
    for (const date of [shiftDate(todayKey, -1), todayKey]) {
      for (const it of dayRow(date, blocks, checkMap, todayKey, since).items) if (it.state === 'pending') out.push({ block: it.block, date })
    }
    return out
  }, [blocks, checks, checkMap, todayKey, checksMissing])
  const askBlock = ask ? blocks.find(b => b.id === ask.blockId) : undefined

  // «¿Lo cumpliste?» bajo cada bloque de hoy que ya empezó o terminó
  const askRow = (b: ScheduleBlock) => {
    const st = stateOf(b.id, todayKey)
    if (st === 'pending' && !canAsk(b, todayKey)) return undefined
    return <CheckButtons state={st} onAnswer={done => handleAnswer(b, todayKey, done)} />
  }

  return (
    <PageShell isMobile={isMobile}>
      <PageHeader
        icon={<CalendarClock size={18} />} color={ACCENT} title="Horario"
        subtitle="Tus obligaciones recurrentes con alarmas" isMobile={isMobile}
        action={
          <Button variant="primary" size="md" icon={<Plus size={14} />} onClick={() => openAdd(view === 'today' ? today : undefined)}
            style={{ background: ACCENT, color: '#0A0E1A', flexShrink: 0 }}>
            Nuevo bloque
          </Button>
        }
      />

      <StatRow isMobile={isMobile} stats={[
        { label: 'Bloques hoy',        value: todayBlocks.length,        color: ACCENT },
        { label: 'Por venir',          value: todayUpcoming,             color: 'var(--cyan)' },
        { label: 'Ahora',              value: nowBlock ? nowBlock.start_time.slice(0, 5) : '—', hint: nowBlock?.title || 'Nada en curso', color: 'var(--green)' },
        { label: 'Planificado hoy',    value: fmtMinutes(todayMinutes),  color: 'var(--amber)' },
      ]} />

      <TabBar<View>
        isMobile={isMobile} active={view} onChange={selectView}
        tabs={[
          { id: 'today', label: `Hoy · ${DAY_NAMES[today]}`, icon: <Sun size={14} />,          color: ACCENT, count: todayBlocks.length },
          { id: 'week',  label: 'Semana',                   icon: <CalendarDays size={14} />, color: 'var(--cyan)', count: blocks.length },
          { id: 'stats', label: 'Cumplimiento',             icon: <ListChecks size={14} />,   color: 'var(--green)', count: toAnswer.length },
        ]}
      />

      {loading ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--dim)', fontFamily: 'var(--font-mono)', fontSize: '13px' }}>
          cargando...
        </div>
      ) : view === 'today' ? (
        /* ── VISTA HOY: agenda + panel de "ahora y próximo" ── */
        <div style={{
          display: 'grid', alignItems: 'start', gap: isMobile ? '12px' : '16px',
          gridTemplateColumns: isDesktop ? 'minmax(0, 1.6fr) minmax(0, 1fr)' : 'minmax(0, 1fr)',
        }}>
          <Panel icon={<Sun size={14} />} title="Agenda de hoy" color={ACCENT} count={todayBlocks.length} isMobile={isMobile}
            action={<PanelAction color={ACCENT} onClick={() => openAdd(today)}><Plus size={12} /> Agregar</PanelAction>}>
            {todayBlocks.length === 0 ? (
              <EmptyState onAdd={() => openAdd(today)} text="No tienes nada programado para hoy" />
            ) : (
              <div style={{ display: 'grid', gap: '10px' }}>
                {todayBlocks.map(b => <ScheduleBlockItem key={b.id} block={b} showStatus {...itemProps} extra={askRow(b)} />)}
              </div>
            )}
          </Panel>

          <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? '12px' : '16px', minWidth: 0 }}>
            <Panel icon={<Radio size={14} />} title="En este momento" color="var(--green)" isMobile={isMobile}>
              <NowCard label="Ahora" block={nowBlock} empty="Nada en curso" color="#00FF88" />
              <div style={{ height: '10px' }} />
              <NowCard
                label={nextBlock ? `Próximo · en ${fmtMinutes(Math.max(0, minsToNext))}` : 'Próximo'}
                block={nextBlock} empty="No quedan bloques hoy" color="#00F5FF"
              />
            </Panel>

            {toAnswer.length > 0 && !checksMissing && (
              <Panel icon={<HelpCircle size={14} />} title="¿Lo cumpliste?" subtitle="Bloques terminados sin respuesta"
                color="var(--amber)" count={toAnswer.length} isMobile={isMobile}>
                <div style={{ display: 'grid', gap: '10px' }}>
                  {toAnswer.map(({ block, date }) => (
                    <div key={checkKey(block.id, date)} style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <div style={{ width: '3px', alignSelf: 'stretch', borderRadius: '3px', background: block.color || ACCENT }} />
                      <div style={{ flex: 1, minWidth: '120px' }}>
                        <div style={{ fontSize: '13px', fontWeight: 500, overflowWrap: 'anywhere' }}>{block.title}</div>
                        <div style={{ fontSize: '11px', color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
                          {date === todayKey ? 'Hoy' : 'Ayer'} · {block.start_time.slice(0, 5)}{block.end_time ? `–${block.end_time.slice(0, 5)}` : ''}
                        </div>
                      </div>
                      <CheckButtons compact label="" state="pending" onAnswer={done => handleAnswer(block, date, done)} />
                    </div>
                  ))}
                </div>
              </Panel>
            )}

            {todayPaused.length > 0 && (
              <Panel icon={<PauseCircle size={14} />} title="Pausados" subtitle="No suenan hasta que los reanudes"
                color="var(--muted)" count={todayPaused.length} isMobile={isMobile}>
                <div style={{ display: 'grid', gap: '10px' }}>
                  {todayPaused.map(b => <ScheduleBlockItem key={b.id} block={b} {...itemProps} />)}
                </div>
              </Panel>
            )}
          </div>
        </div>
      ) : view === 'stats' ? (
        /* ── VISTA CUMPLIMIENTO: resumen de bloques cumplidos y no cumplidos ── */
        <ComplianceView blocks={blocks} checks={checks} missing={checksMissing} isMobile={isMobile} color={ACCENT} onAnswer={handleAnswer} />
      ) : (
        /* ── VISTA SEMANA: un panel por día ── */
        <div style={{
          display: 'grid', alignItems: 'start', gap: isMobile ? '12px' : '16px',
          gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'repeat(auto-fill, minmax(340px, 1fr))',
        }}>
          {WEEK_ORDER.map(day => {
            const dayBlocks = blocksForDay(day)
            const isToday   = day === today
            const mins      = dayBlocks.filter(b => b.active).reduce((a, b) => a + blockMinutes(b), 0)
            return (
              <div key={day} style={{ borderRadius: 'var(--radius-lg)', boxShadow: isToday ? `0 0 0 1px ${ACCENT}66` : 'none' }}>
                <Panel
                  icon={isToday ? <Sun size={14} /> : <CalendarDays size={14} />}
                  title={isToday ? `${DAY_NAMES[day]} · hoy` : DAY_NAMES[day]}
                  subtitle={dayBlocks.length > 0 ? `${fmtMinutes(mins)} planificadas` : undefined}
                  color={isToday ? ACCENT : 'var(--muted)'} count={dayBlocks.length} isMobile={isMobile}
                  action={<PanelAction color={ACCENT} onClick={() => openAdd(day)}><Plus size={12} /> Agregar</PanelAction>}
                >
                  {dayBlocks.length === 0 ? (
                    <p style={{ fontSize: '12px', color: 'var(--muted)', fontStyle: 'italic', margin: 0, padding: '6px 2px' }}>
                      Sin bloques este día
                    </p>
                  ) : (
                    <div style={{ display: 'grid', gap: '10px' }}>
                      {dayBlocks.map(b => (
                        <ScheduleBlockItem key={`${day}-${b.id}`} block={b} showStatus={isToday} {...itemProps} />
                      ))}
                    </div>
                  )}
                </Panel>
              </div>
            )
          })}
        </div>
      )}

      {/* PREGUNTA DESDE LA NOTIFICACIÓN */}
      {ask && !loading && (
        <ModalBackdrop>
          <AskCard
            block={askBlock} date={ask.date} state={askBlock ? stateOf(askBlock.id, ask.date) : 'pending'}
            onAnswer={async done => { if (askBlock) await handleAnswer(askBlock, ask.date, done); closeAsk() }}
            onClose={closeAsk}
          />
        </ModalBackdrop>
      )}

      {toast && (
        <div role="status" style={{
          position: 'fixed', bottom: isMobile ? '84px' : '24px', left: '50%', transform: 'translateX(-50%)', zIndex: 10002,
          background: 'var(--surface)', border: `1px solid ${ACCENT}66`, borderRadius: 'var(--radius-md)',
          padding: '10px 16px', fontSize: '13px', boxShadow: `0 0 24px ${ACCENT}33`, maxWidth: 'calc(100vw - 32px)',
        }}>
          {toast}
        </div>
      )}

      {/* MODAL AGREGAR */}
      {showAdd && (
        <ModalBackdrop>
          <AddScheduleBlockModal
            userId={userId}
            color={ACCENT}
            defaultDay={addDay}
            onAdd={handleAdd}
            onClose={() => setShowAdd(false)}
          />
        </ModalBackdrop>
      )}
    </PageShell>
  )
}

// Tarjeta compacta del bloque en curso / siguiente
function NowCard({ label, block, empty, color }: { label: string; block?: ScheduleBlock; empty: string; color: string }) {
  return (
    <div style={{
      padding: '12px 14px', borderRadius: 'var(--radius-md)',
      background: block ? `${color}0D` : '#ffffff05',
      border: `1px solid ${block ? color + '40' : 'var(--border)'}`,
    }}>
      <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '1px', color: block ? color : 'var(--muted)', marginBottom: '6px', textTransform: 'uppercase' }}>
        {label}
      </div>
      {block ? (
        <>
          <div style={{ fontSize: '14px', fontWeight: 600, lineHeight: 1.35, overflowWrap: 'anywhere' }}>{block.title}</div>
          <div style={{ fontSize: '12px', color: 'var(--muted)', fontFamily: 'var(--font-mono)', marginTop: '4px' }}>
            {block.start_time.slice(0, 5)}{block.end_time ? ` – ${block.end_time.slice(0, 5)}` : ''}
          </div>
        </>
      ) : (
        <div style={{ fontSize: '13px', color: 'var(--muted)' }}>{empty}</div>
      )}
    </div>
  )
}

function EmptyState({ onAdd, text }: { onAdd: () => void; text: string }) {
  return (
    <div style={{ textAlign: 'center', padding: '2rem 1rem' }}>
      <CalendarClock size={30} color={ACCENT} style={{ opacity: 0.4, marginBottom: '10px' }} />
      <p style={{ color: 'var(--muted)', fontSize: '13px', margin: '0 0 14px' }}>{text}</p>
      <Button variant="secondary" size="sm" icon={<Plus size={13} />} onClick={onAdd}
        style={{ background: `${ACCENT}12`, color: ACCENT, borderColor: `${ACCENT}30` }}>
        Agregar bloque
      </Button>
    </div>
  )
}

// Pregunta «¿lo cumpliste?» que abre una notificación del Horario
function AskCard({ block, date, state, onAnswer, onClose }: {
  block?: ScheduleBlock; date: string; state: 'yes' | 'no' | 'pending'
  onAnswer: (done: boolean) => void; onClose: () => void
}) {
  const [y, m, d] = date.split('-').map(Number)
  const when = new Date(y, m - 1, d).toLocaleDateString('es-VE', { weekday: 'long', day: 'numeric', month: 'long' })
  const color = block?.color || ACCENT
  return (
    <div role="dialog" aria-modal="true" aria-label="¿Cumpliste el bloque?" style={{
      width: 'min(420px, calc(100vw - 32px))', background: 'var(--surface)', border: `1px solid ${color}55`,
      borderRadius: 'var(--radius-lg)', padding: '22px', boxShadow: `0 0 40px ${color}22`, textAlign: 'center',
    }}>
      {block ? (
        <>
          <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '1px', color, textTransform: 'uppercase', marginBottom: '8px' }}>¿Lo cumpliste?</div>
          <div style={{ fontSize: '18px', fontWeight: 600, overflowWrap: 'anywhere' }}>{block.title}</div>
          <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '6px', fontFamily: 'var(--font-mono)' }}>
            {when} · {block.start_time.slice(0, 5)}{block.end_time ? `–${block.end_time.slice(0, 5)}` : ''}
          </div>
          {state !== 'pending' && (
            <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '10px' }}>
              Ya respondiste: <strong style={{ color: state === 'yes' ? '#00FF88' : '#FF3860' }}>{state === 'yes' ? 'Sí' : 'No'}</strong>. Puedes cambiarlo.
            </div>
          )}
          <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>
            <Button size="md" icon={<Check size={15} />} onClick={() => onAnswer(true)} style={{ flex: 1, background: '#00FF88', color: '#0A0E1A' }}>Sí</Button>
            <Button size="md" icon={<X size={15} />} onClick={() => onAnswer(false)} style={{ flex: 1, background: '#FF3860', color: '#0A0E1A' }}>No</Button>
          </div>
          <button type="button" onClick={onClose} style={{ marginTop: '12px', background: 'transparent', border: 'none', color: 'var(--muted)', fontSize: '12px', cursor: 'pointer' }}>
            Responder más tarde
          </button>
        </>
      ) : (
        <>
          <div style={{ fontSize: '14px', marginBottom: '14px' }}>Ese bloque ya no existe en tu horario.</div>
          <Button size="md" onClick={onClose}>Cerrar</Button>
        </>
      )}
    </div>
  )
}
