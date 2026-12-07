'use client'

import { useMemo, useState } from 'react'
import type { BankAccount, Currency, DebtPayment, FinanceCategory, FinanceDebt, FinanceSettings, FinanceTransaction, RatesPayload } from '@/types/finance'
import {
  CURRENCY_LIST, CategoryInput, EXPENSE_COLOR, ICON_GROUPS, INCOME_COLOR, accountIcon, convert, defaultSourceFor, fmtCurrency, round2, txInAccount,
} from '@/lib/finance'
import { DebtInput, debtProgress } from '@/lib/financeDebts'
import { localDateKey } from '@/lib/dates'
import { daysBetween, debtPace, dueLabel } from '@/lib/debtSchedule'
import Modal, { fieldInput, fieldLabel } from '@/components/savings/Modal'
import ColorPicker, { firstUnusedColor } from '@/components/ui/ColorPicker'
import Button from '@/components/ui/Button'
import { Plus, Pencil, Trash2, HandCoins, ChevronDown, ChevronUp, CheckCircle2, RotateCcw, Database, CalendarClock, Bell } from 'lucide-react'
import MoneyInput from './MoneyInput'
import CategoryModal from './CategoryModal'
import { Chip, ErrorBox, IconButton, cardStyle } from './ui'

const DEBT_COLOR = '#FF8A00'

export interface DebtPayInput { amount: number; accountId: string | null; date: string; note: string }

interface Props {
  debts: FinanceDebt[]
  payments: DebtPayment[]
  missing: boolean
  categories: FinanceCategory[]
  banks: BankAccount[]
  rates: RatesPayload | null
  settings: FinanceSettings
  isMobile: boolean
  onSaveDebt: (d: DebtInput, id?: string) => Promise<string | null>
  onDeleteDebt: (d: FinanceDebt) => Promise<void>
  onPay: (d: FinanceDebt, p: DebtPayInput) => Promise<string | null>
  onDeletePayment: (d: FinanceDebt, p: DebtPayment) => Promise<void>
  onReopen: (d: FinanceDebt) => Promise<void>
  onCreateCategory: (c: CategoryInput) => Promise<FinanceCategory | string>
}

const fmtDate = (d: string) => {
  const [y, m, dd] = d.split('-').map(Number)
  return new Date(y, m - 1, dd).toLocaleDateString('es-VE', { day: 'numeric', month: 'short', year: 'numeric' })
}

// Deudas: cuánto debes, cuánto has abonado y desde qué cuenta salió cada abono
export default function DebtsTab(props: Props) {
  const { debts, payments, missing, categories, banks, isMobile } = props
  const [form, setForm]       = useState<{ debt?: FinanceDebt } | null>(null)
  const [paying, setPaying]   = useState<FinanceDebt | null>(null)
  const [open, setOpen]       = useState<string | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const [showPaid, setShowPaid] = useState(false)

  const openDebts = debts.filter(d => d.status === 'open')
  const paidDebts = debts.filter(d => d.status === 'paid')

  // Pendiente total por moneda (sin convertir)
  const pendingByCur = useMemo(() => {
    const m = new Map<Currency, number>()
    for (const d of openDebts) m.set(d.currency, round2((m.get(d.currency) ?? 0) + debtProgress(d, payments).pending))
    return [...m.entries()].filter(([, v]) => v > 0)
  }, [openDebts, payments])

  if (missing) {
    return (
      <section style={{ ...cardStyle(isMobile), display: 'flex', gap: '12px', alignItems: 'flex-start', borderColor: '#FFB80055' }}>
        <Database size={20} color="var(--amber)" style={{ flexShrink: 0 }} />
        <div style={{ fontSize: '13px', lineHeight: 1.5 }}>
          <strong>Falta preparar la base de datos para las deudas.</strong> Copia el contenido de <code>supabase/finance_debts.sql</code> y ejecútalo en el editor SQL de Supabase. Luego recarga esta página.
        </div>
      </section>
    )
  }

  const card = (d: FinanceDebt) => {
    const pr = debtProgress(d, payments)
    const cat = categories.find(c => c.id === d.category_id)
    const own = payments.filter(p => p.debt_id === d.id)
    const expanded = open === d.id
    const done = d.status === 'paid'
    const today = localDateKey()
    const pace = done ? null : debtPace(d, pr.paid, today)
    const dueDays = d.due_date ? daysBetween(today, d.due_date) : null
    const dueColor = dueDays == null || done ? 'var(--muted)' : dueDays < 0 ? EXPENSE_COLOR : dueDays <= 3 ? 'var(--amber)' : 'var(--muted)'
    const paceColor = pace?.status === 'late' ? EXPENSE_COLOR : pace?.status === 'behind' ? '#FFB800' : INCOME_COLOR
    return (
      <div key={d.id} style={{
        borderRadius: 'var(--radius-md)', border: `1px solid ${done ? '#00FF8844' : 'var(--border)'}`,
        background: 'var(--surface2)', overflow: 'hidden',
      }}>
        <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
            <div style={{
              width: '40px', height: '40px', borderRadius: '11px', flexShrink: 0, fontSize: '21px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: `${d.color}1f`, border: `1px solid ${d.color}66`,
            }}>{d.icon}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '14px', fontWeight: 600, overflowWrap: 'anywhere' }}>{d.name}</span>
                {done && <span style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.5px', color: INCOME_COLOR, border: `1px solid ${INCOME_COLOR}66`, borderRadius: '999px', padding: '1px 8px' }}>PAGADA</span>}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '2px' }}>
                {cat ? `${cat.icon} ${cat.name}` : 'Sin categoría'} · Total {fmtCurrency(d.amount, d.currency)}
              </div>
              {d.note && <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '4px', fontStyle: 'italic', overflowWrap: 'anywhere' }}>{d.note}</div>}
              {(d.due_date || d.alert_date) && (
                <div style={{ display: 'flex', gap: '4px 12px', flexWrap: 'wrap', fontSize: '12px', marginTop: '6px' }}>
                  {d.due_date && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: dueColor, fontWeight: dueDays != null && dueDays <= 3 && !done ? 600 : 400 }}>
                      <CalendarClock size={12} /> Vence {fmtDate(d.due_date)}{!done && ` · ${dueLabel(d.due_date, today)}`}
                    </span>
                  )}
                  {d.alert_date && !done && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--muted)' }}>
                      <Bell size={12} /> Aviso {fmtDate(d.alert_date)}
                    </span>
                  )}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
              <IconButton title="Editar deuda" onClick={() => setForm({ debt: d })}><Pencil size={13} /></IconButton>
              <IconButton title="Borrar deuda" color="var(--red)" onClick={() => setConfirm(confirm === d.id ? null : d.id)}><Trash2 size={13} /></IconButton>
            </div>
          </div>

          {confirm === d.id && (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', fontSize: '12px', padding: '8px 10px', borderRadius: 'var(--radius-sm)', background: '#FF386012', border: '1px solid #FF386033' }}>
              <span style={{ flex: 1, minWidth: '180px' }}>¿Borrar la deuda? Los gastos de sus abonos se quedan en Movimientos.</span>
              <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>Cancelar</Button>
              <Button size="sm" onClick={async () => { setConfirm(null); await props.onDeleteDebt(d) }} style={{ background: EXPENSE_COLOR, color: '#0A0E1A' }}>Borrar</Button>
            </div>
          )}

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', fontSize: '12px', fontFamily: 'var(--font-mono)', marginBottom: '6px' }}>
              <span style={{ color: INCOME_COLOR }}>Abonado {fmtCurrency(pr.paid, d.currency)}</span>
              <span style={{ color: done ? INCOME_COLOR : DEBT_COLOR, fontWeight: 600 }}>Pendiente {fmtCurrency(pr.pending, d.currency)}</span>
            </div>
            {pace ? (
              <div style={{ position: 'relative', paddingTop: '2px' }}>
                <div role="progressbar" aria-valuenow={pr.pct} aria-valuemin={0} aria-valuemax={100}
                  aria-label={`Progreso de ${d.name}: ${pr.pct}% pagado; deberías ir en ${pace.timePct}%`}
                  style={{ height: '12px', borderRadius: '7px', background: '#ffffff0d', overflow: 'hidden', border: `1px solid ${paceColor}33` }}>
                  <div style={{ width: `${pr.pct}%`, height: '100%', borderRadius: '7px', background: paceColor, transition: 'width 0.4s ease, background 0.3s' }} />
                </div>
                {/* Marca de «dónde deberías ir» según el tiempo transcurrido */}
                <div title={`Deberías llevar ${fmtCurrency(pace.expected, d.currency)} (${pace.timePct}%)`} style={{
                  position: 'absolute', top: '-2px', bottom: '-2px', left: `calc(${pace.timePct}% - 1px)`, width: '3px',
                  borderRadius: '2px', background: 'var(--text)', boxShadow: '0 0 0 1px #0A0E1A',
                }} />
              </div>
            ) : (
              <div role="progressbar" aria-valuenow={pr.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Progreso de ${d.name}`}
                style={{ height: '8px', borderRadius: '6px', background: '#ffffff0d', overflow: 'hidden' }}>
                <div style={{ width: `${pr.pct}%`, height: '100%', borderRadius: '6px', background: done ? INCOME_COLOR : d.color, transition: 'width 0.4s ease' }} />
              </div>
            )}
            <div style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '4px' }}>{pr.pct}% pagado · {pr.count} abono{pr.count === 1 ? '' : 's'}</div>
            {pace && (
              <div style={{ fontSize: '12px', marginTop: '6px', padding: '7px 10px', borderRadius: 'var(--radius-sm)', background: `${paceColor}12`, border: `1px solid ${paceColor}33`, display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <span style={{ color: paceColor, fontWeight: 600 }}>
                  {pace.daysLeft < 0 ? `Vencida · faltan ${fmtCurrency(pr.pending, d.currency)}`
                    : pace.status === 'ok' ? '✓ Vas al día'
                    : `Vas atrasado ${fmtCurrency(Math.max(0, pace.expected - pr.paid), d.currency)}`}
                </span>
                <span style={{ color: 'var(--muted)' }}>
                  Deberías llevar {fmtCurrency(pace.expected, d.currency)} ({pace.timePct}% del tiempo)
                  {pace.perWeek != null && <> · Para pagar a tiempo: <strong style={{ color: 'var(--text)', fontFamily: 'var(--font-mono)' }}>{fmtCurrency(pace.perWeek, d.currency)}</strong> por semana{pace.weeksLeft > 1 ? ` (${pace.weeksLeft} semanas)` : ''}</>}
                </span>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {!done ? (
              <Button size="sm" icon={<HandCoins size={13} />} onClick={() => setPaying(d)} style={{ background: DEBT_COLOR, color: '#0A0E1A' }}>Abonar</Button>
            ) : pr.pending > 0 ? (
              <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} onClick={() => props.onReopen(d)}>Reabrir</Button>
            ) : null}
            {own.length > 0 && (
              <Button size="sm" variant="ghost" icon={expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />} onClick={() => setOpen(expanded ? null : d.id)}>
                {expanded ? 'Ocultar abonos' : 'Ver abonos'}
              </Button>
            )}
          </div>
        </div>

        {expanded && own.length > 0 && (
          <div style={{ borderTop: '1px solid var(--border)', padding: '8px 14px 12px' }}>
            <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '1px', color: 'var(--muted)', margin: '4px 0 8px' }}>HISTORIAL DE ABONOS</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {own.map(p => {
                const acc = banks.find(b => b.id === p.account_id)
                return (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px', padding: '7px 10px', borderRadius: 'var(--radius-sm)', background: '#ffffff05', border: '1px solid var(--border)' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: INCOME_COLOR }}>{fmtCurrency(p.amount, d.currency)}</div>
                      <div style={{ color: 'var(--muted)', marginTop: '2px', overflowWrap: 'anywhere' }}>
                        {fmtDate(p.date)} · {acc ? `${accountIcon(acc)} ${acc.name}` : 'Sin cuenta'}{p.note ? ` · ${p.note}` : ''}
                      </div>
                    </div>
                    <IconButton title="Borrar abono (también borra su gasto)" color="var(--red)" onClick={() => props.onDeletePayment(d, p)}><Trash2 size={12} /></IconButton>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <section style={cardStyle(isMobile)}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 600 }}>Deudas</div>
            <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '2px' }}>
              Cada abono se registra como un gasto y descuenta el saldo de la cuenta que elijas.
            </div>
          </div>
          <Button size="sm" icon={<Plus size={13} />} onClick={() => setForm({})} style={{ background: DEBT_COLOR, color: '#0A0E1A' }}>Nueva deuda</Button>
        </div>
        <div style={{ display: 'flex', gap: '8px 18px', flexWrap: 'wrap', marginTop: '12px', fontSize: '12px' }}>
          <span style={{ color: 'var(--muted)' }}>Abiertas: <strong style={{ color: 'var(--text)' }}>{openDebts.length}</strong></span>
          <span style={{ color: 'var(--muted)' }}>Pagadas: <strong style={{ color: INCOME_COLOR }}>{paidDebts.length}</strong></span>
          {pendingByCur.length > 0 && (
            <span style={{ color: 'var(--muted)' }}>
              Pendiente total:{' '}
              {pendingByCur.map(([c, v], i) => (
                <strong key={c} style={{ color: DEBT_COLOR, fontFamily: 'var(--font-mono)' }}>{i > 0 ? ' · ' : ''}{fmtCurrency(v, c)}</strong>
              ))}
            </span>
          )}
        </div>
      </section>

      {openDebts.length === 0 ? (
        <section style={{ ...cardStyle(isMobile), textAlign: 'center', color: 'var(--muted)', fontSize: '13px' }}>
          {debts.length === 0 ? 'No tienes deudas registradas. Usa «Nueva deuda» para agregar una.' : '¡Sin deudas pendientes! 🎉'}
        </section>
      ) : (
        <div style={{ display: 'grid', gap: '10px', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'repeat(auto-fill, minmax(320px, 1fr))' }}>
          {openDebts.map(card)}
        </div>
      )}

      {paidDebts.length > 0 && (
        <>
          <button type="button" onClick={() => setShowPaid(v => !v)} style={{
            display: 'flex', alignItems: 'center', gap: '8px', alignSelf: 'flex-start', cursor: 'pointer',
            background: 'transparent', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)',
            padding: '6px 12px', color: 'var(--muted)', fontSize: '12px',
          }}>
            <CheckCircle2 size={13} color={INCOME_COLOR} /> {showPaid ? 'Ocultar' : 'Ver'} deudas pagadas ({paidDebts.length})
          </button>
          {showPaid && (
            <div style={{ display: 'grid', gap: '10px', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'repeat(auto-fill, minmax(320px, 1fr))' }}>
              {paidDebts.map(card)}
            </div>
          )}
        </>
      )}

      {form && (
        <DebtModal debt={form.debt} categories={categories} usedColors={debts.map(d => d.color)}
          onCreateCategory={props.onCreateCategory}
          onSubmit={async d => { const err = await props.onSaveDebt(d, form.debt?.id); if (!err) setForm(null); return err }}
          onClose={() => setForm(null)} />
      )}

      {paying && (
        <PayModal debt={paying} pending={debtProgress(paying, payments).pending} banks={banks} rates={props.rates} settings={props.settings}
          onSubmit={async p => { const err = await props.onPay(paying, p); if (!err) setPaying(null); return err }}
          onClose={() => setPaying(null)} />
      )}
    </div>
  )
}

// ── Crear / editar deuda ────────────────────────────────────────────────────

function DebtModal({ debt, categories, usedColors, onSubmit, onCreateCategory, onClose }: {
  debt?: FinanceDebt; categories: FinanceCategory[]; usedColors: string[]
  onSubmit: (d: DebtInput) => Promise<string | null>
  onCreateCategory: (c: CategoryInput) => Promise<FinanceCategory | string>
  onClose: () => void
}) {
  const [name,     setName]     = useState(debt?.name ?? '')
  const [amount,   setAmount]   = useState<number | null>(debt?.amount ?? null)
  const [currency, setCurrency] = useState<Currency>(debt?.currency ?? 'USD')
  const [catId,    setCatId]    = useState<string | null>(debt?.category_id ?? null)
  const [icon,     setIcon]     = useState(debt?.icon ?? '🧾')
  const [color,    setColor]    = useState(debt?.color ?? firstUnusedColor(usedColors))
  const [note,     setNote]     = useState(debt?.note ?? '')
  const [dueDate,  setDueDate]  = useState(debt?.due_date ?? '')
  const [alertDate, setAlertDate] = useState(debt?.alert_date ?? '')
  const [group,    setGroup]    = useState(ICON_GROUPS.length - 2)
  const [newCat,   setNewCat]   = useState(false)
  const [err,      setErr]      = useState('')
  const [saving,   setSaving]   = useState(false)

  const cats = categories.filter(c => c.kind === 'expense' && (!c.archived || c.id === catId))
  const symbol = CURRENCY_LIST.find(c => c.id === currency)?.symbol

  // Elegir categoría propone su icono y color (se pueden cambiar luego)
  function pickCategory(c: FinanceCategory | null) {
    setCatId(c?.id ?? null)
    if (c) { setIcon(c.icon); setColor(c.color) }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) { setErr('Ponle un nombre a la deuda.'); return }
    if (!amount || amount <= 0) { setErr('Escribe el monto total de la deuda.'); return }
    if (dueDate && alertDate && alertDate > dueDate) { setErr('La fecha de alerta no puede ser después del vencimiento.'); return }
    setSaving(true)
    const r = await onSubmit({
      name: name.trim(), amount: round2(amount), currency, category_id: catId, icon, color, note: note.trim() || null,
      due_date: dueDate || null, alert_date: alertDate || null,
    })
    setSaving(false)
    if (r) setErr(r)
  }

  return (
    <>
      <Modal title={debt ? 'Editar deuda' : 'Nueva deuda'} subtitle="Lo que debes y a quién" icon={icon} color={color} onClose={onClose} maxWidth={560}>
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <label style={fieldLabel} htmlFor="debt-name">NOMBRE</label>
            <input id="debt-name" autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={60}
              placeholder="Ej.: Préstamo de Carlos, Tarjeta, Cuota del teléfono" style={fieldInput} />
          </div>

          <div>
            <span style={fieldLabel}>MONEDA</span>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {CURRENCY_LIST.map(c => (
                <Chip key={c.id} active={currency === c.id} color={color} onClick={() => setCurrency(c.id)}>{c.symbol} {c.label}</Chip>
              ))}
            </div>
          </div>

          <div>
            <label style={fieldLabel} htmlFor="debt-amount">MONTO TOTAL</label>
            <MoneyInput id="debt-amount" value={amount} onChange={setAmount} prefix={symbol} big />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
            <div>
              <label style={fieldLabel} htmlFor="debt-due">VENCE EL (OPCIONAL)</label>
              <input id="debt-due" type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} style={fieldInput} />
            </div>
            <div>
              <label style={fieldLabel} htmlFor="debt-alert">AVISARME EL (OPCIONAL)</label>
              <input id="debt-alert" type="date" value={alertDate} max={dueDate || undefined} onChange={e => setAlertDate(e.target.value)} style={fieldInput} />
            </div>
          </div>
          {dueDate && (
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '-6px', alignItems: 'center' }}>
              <span style={{ fontSize: '11px', color: 'var(--muted)' }}>Avisar:</span>
              {[1, 2, 3, 7].map(n => {
                const [y, m, dd] = dueDate.split('-').map(Number)
                const key = localDateKey(new Date(y, m - 1, dd - n))
                return <Chip key={n} active={alertDate === key} color={color} onClick={() => setAlertDate(key)}>{n === 7 ? '1 semana antes' : `${n} día${n > 1 ? 's' : ''} antes`}</Chip>
              })}
              {(dueDate || alertDate) && <Chip active={false} color="var(--muted)" onClick={() => { setDueDate(''); setAlertDate('') }}>Quitar fechas</Chip>}
            </div>
          )}
          {!dueDate && alertDate && (
            <div style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '-6px' }}>
              <button type="button" onClick={() => setAlertDate('')} style={{ background: 'none', border: 'none', color: 'var(--muted)', textDecoration: 'underline', cursor: 'pointer', padding: 0, fontSize: '11px' }}>Quitar aviso</button>
            </div>
          )}
          <div style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '-6px' }}>
            Recibirás una notificación a las 9:00 el día del aviso y el día del vencimiento, mientras la deuda siga abierta.
          </div>

          <div>
            <span style={fieldLabel}>CATEGORÍA DEL GASTO (LOS ABONOS SE REGISTRAN AQUÍ)</span>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <Chip active={!catId} color={color} onClick={() => pickCategory(null)}>Sin categoría</Chip>
              {cats.map(c => (
                <Chip key={c.id} active={catId === c.id} color={c.color} onClick={() => pickCategory(c)}>{c.icon} {c.name}</Chip>
              ))}
              <Chip active={false} color={color} onClick={() => setNewCat(true)}><Plus size={12} /> Nueva</Chip>
            </div>
          </div>

          <div>
            <span style={fieldLabel}>ICONO</span>
            <div style={{ display: 'flex', gap: '4px', overflowX: 'auto', scrollbarWidth: 'none', marginBottom: '8px' }}>
              {ICON_GROUPS.map((g, i) => (
                <button key={g.label} type="button" onClick={() => setGroup(i)} style={{
                  padding: '4px 9px', borderRadius: '999px', fontSize: '11px', whiteSpace: 'nowrap', cursor: 'pointer',
                  background: group === i ? `${color}22` : 'transparent',
                  border: `1px solid ${group === i ? `${color}88` : 'var(--border)'}`,
                  color: group === i ? color : 'var(--muted)',
                }}>{g.label}</button>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(38px, 1fr))', gap: '6px' }}>
              {ICON_GROUPS[group].icons.map(i => (
                <button key={i} type="button" onClick={() => setIcon(i)} aria-pressed={icon === i} aria-label={`Icono ${i}`} style={{
                  height: '38px', borderRadius: '9px', fontSize: '19px', cursor: 'pointer',
                  background: icon === i ? `${color}22` : '#ffffff04', border: `1px solid ${icon === i ? color : 'var(--border)'}`,
                }}>{i}</button>
              ))}
            </div>
          </div>

          <div>
            <span style={fieldLabel}>COLOR</span>
            <ColorPicker value={color} onChange={setColor} usedColors={usedColors} />
          </div>

          <div>
            <label style={fieldLabel} htmlFor="debt-note">NOTA (OPCIONAL)</label>
            <input id="debt-note" value={note} onChange={e => setNote(e.target.value)} maxLength={140}
              placeholder="Ej.: Pagar antes de fin de mes" style={fieldInput} />
          </div>

          <ErrorBox msg={err} />
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={saving} style={{ background: color, color: '#0A0E1A' }}>
              {saving ? 'Guardando…' : debt ? 'Guardar' : 'Crear deuda'}
            </Button>
          </div>
        </form>
      </Modal>

      {newCat && (
        <CategoryModal kind="expense" lockKind usedColors={categories.map(c => c.color)}
          onSubmit={async c => {
            const r = await onCreateCategory(c)
            if (typeof r === 'string') return r
            pickCategory(r)
            setNewCat(false)
            return null
          }}
          onClose={() => setNewCat(false)} />
      )}
    </>
  )
}

// ── Abonar ──────────────────────────────────────────────────────────────────

function PayModal({ debt, pending, banks, rates, settings, onSubmit, onClose }: {
  debt: FinanceDebt; pending: number; banks: BankAccount[]; rates: RatesPayload | null; settings: FinanceSettings
  onSubmit: (p: DebtPayInput) => Promise<string | null>
  onClose: () => void
}) {
  const active = banks.filter(b => !b.archived)
  const [amount,    setAmount]    = useState<number | null>(pending > 0 ? pending : null)
  const [accountId, setAccountId] = useState<string>(active.find(b => b.is_default)?.id ?? active[0]?.id ?? '')
  const [date,      setDate]      = useState(localDateKey())
  const [note,      setNote]      = useState('')
  const [err,       setErr]       = useState('')
  const [saving,    setSaving]    = useState(false)

  const symbol  = CURRENCY_LIST.find(c => c.id === debt.currency)?.symbol
  const account = active.find(b => b.id === accountId)
  // Cuánto saldrá de la cuenta, con la misma conversión que un gasto normal
  const preview = (() => {
    if (!account || !amount || amount <= 0) return null
    const conv = convert(amount, debt.currency, defaultSourceFor(debt.currency, settings), rates, settings)
    if (typeof conv === 'string') return conv
    return txInAccount({ ...conv, amount, currency: debt.currency } as FinanceTransaction, account)
  })()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!amount || amount <= 0) { setErr('Escribe el monto del abono.'); return }
    if (amount > pending + 0.004) { setErr(`El abono supera lo pendiente (${fmtCurrency(pending, debt.currency)}).`); return }
    if (!date) { setErr('Elige la fecha.'); return }
    setSaving(true)
    const r = await onSubmit({ amount: round2(amount), accountId: accountId || null, date, note: note.trim() })
    setSaving(false)
    if (r) setErr(r)
  }

  return (
    <Modal title={`Abonar a ${debt.name}`} subtitle={`Pendiente: ${fmtCurrency(pending, debt.currency)}`} icon={debt.icon} color={DEBT_COLOR} onClose={onClose} maxWidth={520}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div>
          <label style={fieldLabel} htmlFor="pay-amount">MONTO DEL ABONO ({debt.currency})</label>
          <MoneyInput id="pay-amount" value={amount} onChange={setAmount} prefix={symbol} big autoFocus />
          <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
            <Chip active={amount === pending} color={DEBT_COLOR} onClick={() => setAmount(pending)}>Todo lo pendiente</Chip>
            <Chip active={false} color={DEBT_COLOR} onClick={() => setAmount(round2(pending / 2))}>La mitad</Chip>
          </div>
        </div>

        <div>
          <span style={fieldLabel}>CUENTA DE ORIGEN</span>
          {active.length === 0 ? (
            <p style={{ fontSize: '12px', color: 'var(--muted)', margin: 0 }}>
              No tienes cuentas creadas: el abono se registrará como gasto sin cuenta. Puedes agregarlas en la pestaña Bancos.
            </p>
          ) : (
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {active.map(b => (
                <Chip key={b.id} active={accountId === b.id} color={b.color} onClick={() => setAccountId(b.id)}>
                  {accountIcon(b)} {b.name} · {b.currency}
                </Chip>
              ))}
              <Chip active={!accountId} color="var(--muted)" onClick={() => setAccountId('')}>Sin cuenta</Chip>
            </div>
          )}
          {typeof preview === 'string' ? (
            <div style={{ fontSize: '12px', color: 'var(--amber)', marginTop: '6px' }}>{preview}</div>
          ) : preview != null && account ? (
            <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '6px' }}>
              Se descontarán <strong style={{ color: EXPENSE_COLOR, fontFamily: 'var(--font-mono)' }}>{fmtCurrency(preview, account.currency)}</strong> de {account.name}.
            </div>
          ) : null}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.4fr)', gap: '10px' }}>
          <div>
            <label style={fieldLabel} htmlFor="pay-date">FECHA</label>
            <input id="pay-date" type="date" value={date} max={localDateKey()} onChange={e => setDate(e.target.value)} style={fieldInput} />
          </div>
          <div>
            <label style={fieldLabel} htmlFor="pay-note">NOTA (OPCIONAL)</label>
            <input id="pay-note" value={note} onChange={e => setNote(e.target.value)} maxLength={80} placeholder="Ej.: Cuota de diciembre" style={fieldInput} />
          </div>
        </div>

        <ErrorBox msg={err} />
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving} style={{ background: DEBT_COLOR, color: '#0A0E1A' }}>
            {saving ? 'Registrando…' : 'Registrar abono'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
