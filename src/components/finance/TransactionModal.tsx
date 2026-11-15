'use client'

import { useMemo, useState } from 'react'
import type {
  Currency, FinanceCategory, FinanceSettings, FinanceTransaction, PayMethod, RateSource, RatesPayload, TxKind,
} from '@/types/finance'
import type { SavingsGoalWithProgress } from '@/types/savings'
import {
  CURRENCY_LIST, PAY_METHODS, RATE_LABELS, EXPENSE_COLOR, INCOME_COLOR, TxInput, Converted,
  convert, defaultSourceFor, fmtCurrency, fmtRate, parseAmount, rateValue, round2, usdSource,
} from '@/lib/finance'
import { localDateKey, daysAgoKey } from '@/lib/dates'
import Modal, { fieldInput, fieldLabel } from '@/components/savings/Modal'
import Button from '@/components/ui/Button'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { Chip, ErrorBox, Segmented } from './ui'

export interface TxFormResult { tx: TxInput; goalId: string | null }

interface Props {
  initialKind: TxKind
  tx?: FinanceTransaction              // editar
  copyOf?: FinanceTransaction          // duplicar
  categories: FinanceCategory[]
  rates: RatesPayload | null
  settings: FinanceSettings
  savingsGoals: SavingsGoalWithProgress[]
  onSubmit: (r: TxFormResult) => Promise<string | null>
  onClose: () => void
}

export default function TransactionModal({ initialKind, tx, copyOf, categories, rates, settings, savingsGoals, onSubmit, onClose }: Props) {
  const base = tx ?? copyOf
  const [kind,     setKind]     = useState<TxKind>(base?.kind ?? initialKind)
  const [raw,      setRaw]      = useState(base ? String(base.amount).replace('.', ',') : '')
  const [currency, setCurrency] = useState<Currency>(base?.currency ?? 'USD')
  const [source,   setSource]   = useState<RateSource>(base?.rate_source ?? defaultSourceFor('USD', settings))
  const [catId,    setCatId]    = useState<string | null>(base?.category_id ?? null)
  const [date,     setDate]     = useState(tx?.date ?? localDateKey())
  const [method,   setMethod]   = useState<PayMethod>(base?.payment_method ?? 'efectivo')
  const [desc,     setDesc]     = useState(base?.description ?? '')
  const [goalId,   setGoalId]   = useState('')
  const [keepRate, setKeepRate] = useState(!!tx)
  const [error,    setError]    = useState('')
  const [saving,   setSaving]   = useState(false)

  const color  = kind === 'income' ? INCOME_COLOR : EXPENSE_COLOR
  const amount = parseAmount(raw)
  const cats   = categories.filter(c => c.kind === kind && (!c.archived || c.id === catId))

  // Al editar se puede conservar la tasa original si no cambian moneda ni tasa
  const canKeep = !!tx && tx.currency === currency && tx.rate_source === source
  const conv: Converted | string | null = useMemo(() => {
    if (!Number.isFinite(amount) || amount <= 0) return null
    if (canKeep && keepRate && tx) {
      const ves = round2(amount * tx.rate)
      const usd = currency === 'USD' || currency === 'USDT' ? round2(amount) : round2(ves / tx.usd_rate)
      return { rate: tx.rate, usd_rate: tx.usd_rate, amount_ves: ves, amount_usd: usd }
    }
    return convert(amount, currency, source, rates, settings)
  }, [amount, currency, source, rates, settings, canKeep, keepRate, tx])

  function changeCurrency(c: Currency) {
    setCurrency(c)
    if (c !== 'VES') setSource(defaultSourceFor(c, settings))
  }

  function changeKind(k: TxKind) {
    setKind(k)
    if (catId && categories.find(c => c.id === catId)?.kind !== k) setCatId(null)
    if (k === 'income') setGoalId('')
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!Number.isFinite(amount) || amount <= 0) { setError('Escribe un monto mayor que cero.'); return }
    if (typeof conv === 'string') { setError(conv); return }
    if (!conv) return
    if (!date) { setError('Elige la fecha.'); return }
    setSaving(true)
    const err = await onSubmit({
      tx: {
        kind, amount, currency, rate_source: currency === 'VES' ? (canKeep && keepRate && tx ? tx.rate_source : usdSource(settings)) : source, ...conv,
        category_id: catId, description: desc.trim() || null, date, payment_method: method,
        savings_goal_id: tx?.savings_goal_id ?? (goalId || null),
      },
      goalId: !tx && goalId ? goalId : null,
    })
    setSaving(false)
    if (err) setError(err)
  }

  const sourceOptions: RateSource[] = currency === 'EUR' ? ['bcv_eur', 'custom'] : ['bcv_usd', 'binance', 'custom']
  const title = tx ? 'Editar movimiento' : copyOf ? 'Duplicar movimiento' : kind === 'income' ? 'Nuevo ingreso' : 'Nuevo gasto'

  return (
    <Modal title={title} icon={kind === 'income' ? <ArrowUpRight size={17} /> : <ArrowDownRight size={17} />} color={color} onClose={onClose} maxWidth={560}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <Segmented value={kind} onChange={changeKind} color={color} options={[
          { id: 'expense', label: 'Gasto' }, { id: 'income', label: 'Ingreso' },
        ]} />

        <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '8px' }}>
          <div>
            <label style={fieldLabel} htmlFor="fin-amount">MONTO</label>
            <input id="fin-amount" autoFocus value={raw} onChange={e => setRaw(e.target.value)} inputMode="decimal" placeholder="0,00"
              style={{ ...fieldInput, fontSize: '18px', fontFamily: 'var(--font-mono)', fontWeight: 600 }} />
          </div>
          <div>
            <label style={fieldLabel} htmlFor="fin-currency">MONEDA</label>
            <select id="fin-currency" value={currency} onChange={e => changeCurrency(e.target.value as Currency)} style={{ ...fieldInput, height: '46px' }}>
              {CURRENCY_LIST.map(c => <option key={c.id} value={c.id}>{c.symbol} · {c.label}</option>)}
            </select>
          </div>
        </div>

        {currency !== 'VES' && (
          <div>
            <label style={fieldLabel}>TASA A USAR</label>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {sourceOptions.map(s => {
                const v = rateValue(s, rates, settings)
                return (
                  <Chip key={s} active={source === s} color={color} onClick={() => setSource(s)}>
                    {s === 'custom' ? settings.custom_rate_label : RATE_LABELS[s]} · {v ? fmtRate(v) : 'n/d'}
                  </Chip>
                )
              })}
            </div>
          </div>
        )}

        {tx && canKeep && (
          <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '12px', color: 'var(--muted)', cursor: 'pointer' }}>
            <input type="checkbox" checked={keepRate} onChange={e => setKeepRate(e.target.checked)} />
            Mantener la tasa del día del movimiento ({fmtRate(tx.currency === 'VES' ? tx.usd_rate : tx.rate)} Bs)
          </label>
        )}

        {conv && typeof conv !== 'string' && (
          <div style={{
            display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap',
            padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: `${color}0d`, border: `1px solid ${color}33`,
            fontSize: '12px', fontFamily: 'var(--font-mono)',
          }}>
            <span>≈ {fmtCurrency(conv.amount_ves, 'VES')}</span>
            <span>≈ {fmtCurrency(conv.amount_usd, 'USD')}</span>
            <span style={{ color: 'var(--muted)' }}>tasa {fmtRate(currency === 'VES' ? conv.usd_rate : conv.rate)}</span>
          </div>
        )}

        <div>
          <label style={fieldLabel}>CATEGORÍA</label>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {cats.map(c => (
              <Chip key={c.id} active={catId === c.id} color={c.color} onClick={() => setCatId(catId === c.id ? null : c.id)}>
                <span>{c.icon}</span> {c.name}
              </Chip>
            ))}
            {cats.length === 0 && <span style={{ fontSize: '12px', color: 'var(--muted)' }}>No hay categorías de este tipo. Créalas en Ajustes.</span>}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <div>
            <label style={fieldLabel} htmlFor="fin-date">FECHA</label>
            <input id="fin-date" type="date" value={date} max={localDateKey()} onChange={e => setDate(e.target.value)}
              style={{ ...fieldInput, colorScheme: 'dark' }} />
            <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
              <Chip active={date === localDateKey()} color={color} onClick={() => setDate(localDateKey())}>Hoy</Chip>
              <Chip active={date === daysAgoKey(1)} color={color} onClick={() => setDate(daysAgoKey(1))}>Ayer</Chip>
            </div>
          </div>
          <div>
            <label style={fieldLabel} htmlFor="fin-method">MÉTODO</label>
            <select id="fin-method" value={method} onChange={e => setMethod(e.target.value as PayMethod)} style={fieldInput}>
              {PAY_METHODS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label style={fieldLabel} htmlFor="fin-desc">DESCRIPCIÓN (OPCIONAL)</label>
          <input id="fin-desc" value={desc} onChange={e => setDesc(e.target.value)} maxLength={140}
            placeholder={kind === 'income' ? 'Ej.: pago de la quincena' : 'Ej.: almuerzo con amigos'} style={fieldInput} />
        </div>

        {!tx && kind === 'expense' && savingsGoals.length > 0 && (
          <div>
            <label style={fieldLabel} htmlFor="fin-goal">ABONAR A UNA META DEL ALMACÉN (OPCIONAL)</label>
            <select id="fin-goal" value={goalId} onChange={e => setGoalId(e.target.value)} style={fieldInput}>
              <option value="">No, es un gasto normal</option>
              {savingsGoals.map(g => <option key={g.id} value={g.id}>{g.icon} {g.title} · faltan {fmtCurrency(g.remaining, 'USD')}</option>)}
            </select>
            {goalId && (
              <p style={{ fontSize: '11px', color: 'var(--muted)', margin: '6px 0 0', lineHeight: 1.4 }}>
                Se abonará {conv && typeof conv !== 'string' ? fmtCurrency(conv.amount_usd, 'USD') : 'el monto en $'} a la meta y se sumará a tu saldo del Almacén.
              </p>
            )}
          </div>
        )}

        <ErrorBox msg={error} />

        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving} style={{ background: color, color: '#0A0E1A' }}>
            {saving ? 'Guardando…' : tx ? 'Guardar cambios' : 'Registrar'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
