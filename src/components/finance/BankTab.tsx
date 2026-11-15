'use client'

import { useState } from 'react'
import type { BankAccount, BankAdjustment, FinanceCategory, FinanceSettings, FinanceTransaction, RatesPayload } from '@/types/finance'
import {
  BankInput, EXPENSE_COLOR, INCOME_COLOR, PAY_METHODS, bankSummary, fmtCurrency, methodLabel, rateValue, txInAccount, usdSource,
} from '@/lib/finance'
import { localDateKey } from '@/lib/dates'
import Modal, { fieldInput, fieldLabel } from '@/components/savings/Modal'
import ColorPicker, { firstUnusedColor } from '@/components/ui/ColorPicker'
import Button from '@/components/ui/Button'
import { Building2, Plus, Pencil, ArrowDownToLine, ArrowUpFromLine, Star, Archive, Trash2, Database } from 'lucide-react'
import MoneyInput from './MoneyInput'
import RateHint from './RateHint'
import { Chip, ErrorBox, IconButton, Segmented, cardStyle } from './ui'

const BANK_COLOR = '#4D7CFF'

export const VE_BANKS = [
  'Banco de Venezuela', 'Banesco', 'Mercantil', 'BBVA Provincial', 'BNC', 'Bancamiga', 'Banco del Tesoro',
  'Bicentenario', 'Venezolano de Crédito', 'Banco Exterior', 'Banplus', 'Bancaribe', 'BFC Fondo Común',
  'Banco Plaza', 'Sofitasa', 'Banco Activo', '100% Banco', 'Banfanb', 'Mi Banco', 'Bancrecer', 'Banco Caroní',
]

const NATIONAL = PAY_METHODS.filter(m => m.bank)

interface Props {
  banks: BankAccount[]
  adjustments: BankAdjustment[]
  txs: FinanceTransaction[]
  categories: FinanceCategory[]
  rates: RatesPayload | null
  settings: FinanceSettings
  isMobile: boolean
  missingV2: boolean
  onSaveBank: (b: BankInput, id?: string) => Promise<string | null>
  onArchiveBank: (b: BankAccount) => Promise<void>
  onAddAdjustment: (a: Pick<BankAdjustment, 'account_id' | 'kind' | 'amount' | 'note' | 'date'>) => Promise<string | null>
  onDeleteAdjustment: (a: BankAdjustment) => Promise<void>
}

export default function BankTab(p: Props) {
  const { banks, adjustments, txs, categories, rates, settings, isMobile } = p
  const [form,   setForm]   = useState<{ bank?: BankAccount } | null>(null)
  const [adjust, setAdjust] = useState<{ account: BankAccount; kind: 'in' | 'out' } | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  if (p.missingV2) {
    return (
      <section style={{ ...cardStyle(isMobile), display: 'flex', gap: '12px', borderColor: '#FFB80055' }}>
        <Database size={20} color="var(--amber)" style={{ flexShrink: 0 }} />
        <div style={{ fontSize: '13px', lineHeight: 1.5 }}>
          <strong>Falta un paso en la base de datos.</strong> Ejecuta <code>supabase/finance_v2.sql</code> en el editor SQL de Supabase para activar el Banco y los nuevos medios de pago. Luego recarga la página.
        </div>
      </section>
    )
  }

  const active = banks.filter(b => !b.archived)
  const usdRate = rateValue(usdSource(settings), rates, settings)
  let totalVes = 0
  for (const b of active) {
    const s = bankSummary(b, txs, adjustments)
    totalVes += b.currency === 'VES' ? s.balance : usdRate ? s.balance * usdRate : 0
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <section style={{ ...cardStyle(isMobile), background: `linear-gradient(135deg, ${BANK_COLOR}18, var(--surface) 60%)`, borderColor: `${BANK_COLOR}44` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: '11px', color: BANK_COLOR, fontWeight: 600, letterSpacing: '1px' }}>SALDO TOTAL EN BANCOS</div>
            <div style={{ fontSize: isMobile ? '22px' : '26px', fontWeight: 700, fontFamily: 'var(--font-mono)', marginTop: '4px' }}>{fmtCurrency(totalVes, 'VES')}</div>
            {usdRate && <div style={{ fontSize: '12px', color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>≈ {fmtCurrency(totalVes / usdRate, 'USD')} a tasa del día</div>}
          </div>
          <Button icon={<Plus size={14} />} onClick={() => setForm({})} style={{ background: BANK_COLOR, color: '#fff' }}>Agregar banco</Button>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '12px', fontSize: '11px', color: 'var(--muted)', alignItems: 'center' }}>
          Vinculado con:
          {NATIONAL.map(m => <span key={m.id} style={{ padding: '3px 8px', borderRadius: '999px', border: `1px solid ${m.color}55`, color: m.color }}>{m.icon} {m.label}</span>)}
        </div>
      </section>

      {active.length === 0 && (
        <section style={{ ...cardStyle(isMobile), textAlign: 'center', color: 'var(--muted)', fontSize: '13px', lineHeight: 1.6 }}>
          <Building2 size={28} color={BANK_COLOR} style={{ marginBottom: '6px' }} /><br />
          Agrega tu cuenta de banco con su saldo inicial. Cada gasto o ingreso que hagas con <strong>tarjeta, pago móvil o transferencia</strong> moverá su saldo automáticamente.
        </section>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '10px', alignItems: 'start' }}>
        {active.map(b => {
          const s = bankSummary(b, txs, adjustments)
          const cur = b.currency === 'VES' ? 'VES' : 'USD'
          const open = openId === b.id
          return (
            <section key={b.id} style={{ ...cardStyle(isMobile), borderColor: `${b.color}55` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', minWidth: 0 }}>
                  <div style={{
                    width: '38px', height: '38px', borderRadius: '10px', flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: `${b.color}1f`, border: `1px solid ${b.color}55`, color: b.color,
                  }}><Building2 size={18} /></div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: 600, display: 'flex', gap: '6px', alignItems: 'center' }}>
                      {b.name} {b.is_default && <Star size={12} color="#FFB800" fill="#FFB800" aria-label="Predeterminada" />}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--muted)' }}>{b.bank || 'Banco'} · {b.currency === 'VES' ? 'Bolívares' : 'Dólares'}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <IconButton title="Editar cuenta" onClick={() => setForm({ bank: b })}><Pencil size={13} /></IconButton>
                  <IconButton title="Archivar cuenta" onClick={() => p.onArchiveBank(b)}><Archive size={13} /></IconButton>
                </div>
              </div>

              <div style={{ fontSize: '24px', fontWeight: 700, fontFamily: 'var(--font-mono)', margin: '12px 0 2px', color: s.balance < 0 ? EXPENSE_COLOR : 'var(--text)' }}>
                {fmtCurrency(s.balance, cur)}
              </div>
              {b.currency === 'VES' && usdRate && (
                <div style={{ fontSize: '11px', color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>≈ {fmtCurrency(s.balance / usdRate, 'USD')}</div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px', margin: '12px 0', fontSize: '11px' }}>
                <Stat label="Saldo inicial" value={fmtCurrency(b.initial_balance, cur)} />
                <Stat label="Ingresos" value={`+${fmtCurrency(s.income, cur)}`} color={INCOME_COLOR} />
                <Stat label="Gastos" value={`−${fmtCurrency(s.expense, cur)}`} color={EXPENSE_COLOR} />
                <Stat label="Ajustes" value={`${s.adjIn - s.adjOut >= 0 ? '+' : '−'}${fmtCurrency(Math.abs(s.adjIn - s.adjOut), cur)}`} />
              </div>

              <div style={{ display: 'flex', gap: '6px' }}>
                <Button size="sm" variant="ghost" icon={<ArrowDownToLine size={13} />} onClick={() => setAdjust({ account: b, kind: 'in' })}
                  style={{ flex: 1, color: INCOME_COLOR, borderColor: `${INCOME_COLOR}55` }}>Entrada</Button>
                <Button size="sm" variant="ghost" icon={<ArrowUpFromLine size={13} />} onClick={() => setAdjust({ account: b, kind: 'out' })}
                  style={{ flex: 1, color: EXPENSE_COLOR, borderColor: `${EXPENSE_COLOR}55` }}>Salida</Button>
                <Button size="sm" variant="ghost" onClick={() => setOpenId(open ? null : b.id)} style={{ flex: 1 }}>
                  {open ? 'Ocultar' : 'Historial'}
                </Button>
              </div>

              {open && <History account={b} txs={txs} adjustments={adjustments} categories={categories} onDeleteAdjustment={p.onDeleteAdjustment} />}
            </section>
          )
        })}
      </div>

      {banks.some(b => b.archived) && (
        <p style={{ fontSize: '11px', color: 'var(--muted)', margin: 0 }}>
          Archivadas: {banks.filter(b => b.archived).map(b => b.name).join(', ')} ·{' '}
          {banks.filter(b => b.archived).map(b => (
            <button key={b.id} type="button" onClick={() => p.onArchiveBank(b)} style={{ background: 'none', border: 'none', color: BANK_COLOR, cursor: 'pointer', fontSize: '11px' }}>
              Restaurar {b.name}
            </button>
          ))}
        </p>
      )}

      {form && (
        <BankModal bank={form.bank} rates={rates} settings={settings}
          usedColors={banks.filter(b => b.id !== form.bank?.id).map(b => b.color)}
          onClose={() => setForm(null)}
          onSubmit={async v => { const e = await p.onSaveBank(v, form.bank?.id); if (!e) setForm(null); return e }} />
      )}
      {adjust && (
        <AdjustModal account={adjust.account} kind={adjust.kind} rates={rates} settings={settings}
          onClose={() => setAdjust(null)}
          onSubmit={async v => { const e = await p.onAddAdjustment(v); if (!e) setAdjust(null); return e }} />
      )}
    </div>
  )
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div style={{ padding: '6px 8px', borderRadius: '8px', background: '#ffffff05', border: '1px solid var(--border)', minWidth: 0 }}>
      <div style={{ color: 'var(--muted)', fontSize: '10px' }}>{label}</div>
      <div style={{ fontFamily: 'var(--font-mono)', color: color ?? 'var(--text)', overflowWrap: 'anywhere' }}>{value}</div>
    </div>
  )
}

function History({ account, txs, adjustments, categories, onDeleteAdjustment }: {
  account: BankAccount; txs: FinanceTransaction[]; adjustments: BankAdjustment[]; categories: FinanceCategory[]
  onDeleteAdjustment: (a: BankAdjustment) => Promise<void>
}) {
  const cur = account.currency === 'VES' ? 'VES' : 'USD'
  const catMap = new Map(categories.map(c => [c.id, c]))
  const rows = [
    ...txs.filter(t => t.bank_account_id === account.id).map(t => ({
      key: t.id, date: t.date, created: t.created_at, sign: t.kind === 'income' ? 1 : -1, amount: txInAccount(t, account),
      title: t.description || catMap.get(t.category_id ?? '')?.name || (t.kind === 'income' ? 'Ingreso' : 'Gasto'),
      sub: methodLabel(t.payment_method), adj: null as BankAdjustment | null,
    })),
    ...adjustments.filter(a => a.account_id === account.id).map(a => ({
      key: a.id, date: a.date, created: a.created_at, sign: a.kind === 'in' ? 1 : -1, amount: a.amount,
      title: a.note || (a.kind === 'in' ? 'Ajuste de entrada' : 'Ajuste de salida'), sub: 'Ajuste manual', adj: a,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created)).slice(0, 40)

  if (!rows.length) return <p style={{ fontSize: '12px', color: 'var(--muted)', margin: '12px 0 0' }}>Sin movimientos en esta cuenta todavía.</p>
  return (
    <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '6px', borderTop: '1px solid var(--border)', paddingTop: '10px' }}>
      {rows.map(r => {
        const [y, m, d] = r.date.split('-').map(Number)
        return (
          <div key={r.key} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.title}</div>
              <div style={{ fontSize: '10px', color: 'var(--muted)' }}>{new Date(y, m - 1, d).toLocaleDateString('es-VE', { day: 'numeric', month: 'short' })} · {r.sub}</div>
            </div>
            <span style={{ fontFamily: 'var(--font-mono)', color: r.sign > 0 ? INCOME_COLOR : EXPENSE_COLOR }}>
              {r.sign > 0 ? '+' : '−'}{fmtCurrency(r.amount, cur)}
            </span>
            {r.adj && <IconButton title="Borrar ajuste" color={EXPENSE_COLOR} onClick={() => onDeleteAdjustment(r.adj!)}><Trash2 size={12} /></IconButton>}
          </div>
        )
      })}
    </div>
  )
}

function BankModal({ bank, rates, settings, usedColors, onSubmit, onClose }: {
  bank?: BankAccount; rates: RatesPayload | null; settings: FinanceSettings; usedColors: string[]
  onSubmit: (b: BankInput) => Promise<string | null>; onClose: () => void
}) {
  const [name,     setName]     = useState(bank?.name ?? '')
  const [bankName, setBankName] = useState(bank?.bank ?? '')
  const [currency, setCurrency] = useState<'VES' | 'USD'>(bank?.currency ?? 'VES')
  const [initial,  setInitial]  = useState<number | null>(bank?.initial_balance ?? null)
  const [color,    setColor]    = useState(bank?.color ?? firstUnusedColor(usedColors))
  const [isDef,    setIsDef]    = useState(bank?.is_default ?? usedColors.length === 0)
  const [err,      setErr]      = useState('')
  const [saving,   setSaving]   = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() && !bankName.trim()) { setErr('Ponle un nombre a la cuenta.'); return }
    setSaving(true)
    const r = await onSubmit({ name: name.trim() || bankName.trim(), bank: bankName.trim(), currency, initial_balance: initial ?? 0, color, is_default: isDef })
    setSaving(false)
    if (r) setErr(r)
  }

  return (
    <Modal title={bank ? 'Editar cuenta de banco' : 'Agregar banco'} icon={<Building2 size={17} />} color={color} onClose={onClose} maxWidth={520}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div>
          <label style={fieldLabel} htmlFor="bk-bank">BANCO</label>
          <input id="bk-bank" list="ve-banks" value={bankName} onChange={e => setBankName(e.target.value)} placeholder="Elige o escribe tu banco" style={fieldInput} />
          <datalist id="ve-banks">{VE_BANKS.map(b => <option key={b} value={b} />)}</datalist>
        </div>
        <div>
          <label style={fieldLabel} htmlFor="bk-name">NOMBRE DE LA CUENTA</label>
          <input id="bk-name" value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="Ej.: Cuenta nómina" style={fieldInput} />
        </div>
        <div>
          <span style={fieldLabel}>MONEDA DE LA CUENTA</span>
          <Segmented value={currency} onChange={setCurrency} color={color} options={[{ id: 'VES', label: 'Bolívares (Bs.)' }, { id: 'USD', label: 'Dólares ($)' }]} />
        </div>
        <div>
          <label style={fieldLabel} htmlFor="bk-initial">SALDO INICIAL</label>
          <MoneyInput id="bk-initial" value={initial} onChange={setInitial} prefix={currency === 'VES' ? 'Bs.' : '$'} />
          <RateHint amount={initial} currency={currency} source={usdSource(settings)} rates={rates} settings={settings} color={color} />
        </div>
        <div>
          <span style={fieldLabel}>COLOR</span>
          <ColorPicker value={color} onChange={setColor} usedColors={usedColors} />
        </div>
        <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '12px', cursor: 'pointer' }}>
          <input type="checkbox" checked={isDef} onChange={e => setIsDef(e.target.checked)} />
          Usar esta cuenta por defecto para tarjeta, pago móvil y transferencia
        </label>
        <ErrorBox msg={err} />
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving} style={{ background: color, color: '#0A0E1A' }}>{saving ? 'Guardando…' : bank ? 'Guardar' : 'Agregar'}</Button>
        </div>
      </form>
    </Modal>
  )
}

function AdjustModal({ account, kind: initialKind, rates, settings, onSubmit, onClose }: {
  account: BankAccount; kind: 'in' | 'out'; rates: RatesPayload | null; settings: FinanceSettings
  onSubmit: (a: Pick<BankAdjustment, 'account_id' | 'kind' | 'amount' | 'note' | 'date'>) => Promise<string | null>; onClose: () => void
}) {
  const [kind,   setKind]   = useState(initialKind)
  const [amount, setAmount] = useState<number | null>(null)
  const [note,   setNote]   = useState('')
  const [date,   setDate]   = useState(localDateKey())
  const [err,    setErr]    = useState('')
  const [saving, setSaving] = useState(false)
  const color = kind === 'in' ? INCOME_COLOR : EXPENSE_COLOR

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!amount || amount <= 0) { setErr('Escribe un monto mayor que cero.'); return }
    setSaving(true)
    const r = await onSubmit({ account_id: account.id, kind, amount, note: note.trim() || null, date })
    setSaving(false)
    if (r) setErr(r)
  }

  return (
    <Modal title={kind === 'in' ? 'Entrada al banco' : 'Salida del banco'} subtitle={`${account.name}${account.bank ? ` · ${account.bank}` : ''}`}
      icon={kind === 'in' ? <ArrowDownToLine size={17} /> : <ArrowUpFromLine size={17} />} color={color} onClose={onClose} maxWidth={460}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <Segmented value={kind} onChange={setKind} color={color} options={[{ id: 'in', label: 'Entrada' }, { id: 'out', label: 'Salida' }]} />
        <div>
          <label style={fieldLabel} htmlFor="adj-amount">MONTO</label>
          <MoneyInput id="adj-amount" autoFocus big value={amount} onChange={setAmount} prefix={account.currency === 'VES' ? 'Bs.' : '$'} />
          <RateHint amount={amount} currency={account.currency} source={usdSource(settings)} rates={rates} settings={settings} color={color} />
        </div>
        <div>
          <label style={fieldLabel} htmlFor="adj-note">MOTIVO (OPCIONAL)</label>
          <input id="adj-note" value={note} onChange={e => setNote(e.target.value)} maxLength={100}
            placeholder={kind === 'in' ? 'Ej.: corrección de saldo, intereses' : 'Ej.: comisión bancaria'} style={fieldInput} />
        </div>
        <div>
          <label style={fieldLabel} htmlFor="adj-date">FECHA</label>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            <input id="adj-date" type="date" value={date} max={localDateKey()} onChange={e => setDate(e.target.value)} style={{ ...fieldInput, colorScheme: 'dark' }} />
            <Chip active={date === localDateKey()} color={color} onClick={() => setDate(localDateKey())}>Hoy</Chip>
          </div>
        </div>
        <p style={{ margin: 0, fontSize: '11px', color: 'var(--muted)', lineHeight: 1.5 }}>
          Los ajustes solo cambian el saldo del banco; no cuentan como gasto ni ingreso en tus reportes.
        </p>
        <ErrorBox msg={err} />
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving} style={{ background: color, color: '#0A0E1A' }}>{saving ? 'Guardando…' : 'Registrar'}</Button>
        </div>
      </form>
    </Modal>
  )
}
