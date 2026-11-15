'use client'

import { useMemo, useState } from 'react'
import type {
  BankAccount, Currency, FinanceCategory, FinanceSettings, FinanceTransaction, PayMethod, RateSource, RatesPayload, TxKind,
} from '@/types/finance'
import type { SavingsGoalWithProgress } from '@/types/savings'
import {
  CURRENCY_LIST, PAY_METHODS, RATE_LABELS, EXPENSE_COLOR, INCOME_COLOR, TxInput, Converted, CategoryInput,
  convert, defaultSourceFor, fmtCurrency, fmtRate, rateValue, round2, isBankMethod,
} from '@/lib/finance'
import { localDateKey, daysAgoKey } from '@/lib/dates'
import Modal, { fieldInput, fieldLabel } from '@/components/savings/Modal'
import Button from '@/components/ui/Button'
import { ArrowDownRight, ArrowUpRight, Plus, Lock } from 'lucide-react'
import MoneyInput from './MoneyInput'
import RateHint from './RateHint'
import CategoryModal from './CategoryModal'
import { Chip, ErrorBox, Segmented } from './ui'

export interface TxFormResult { tx: TxInput; goalId: string | null }

interface Props {
  initialKind: TxKind
  tx?: FinanceTransaction              // editar
  copyOf?: FinanceTransaction          // duplicar
  categories: FinanceCategory[]
  banks: BankAccount[]
  rates: RatesPayload | null
  settings: FinanceSettings
  savingsGoals: SavingsGoalWithProgress[]
  onSubmit: (r: TxFormResult) => Promise<string | null>
  onCreateCategory: (c: CategoryInput) => Promise<FinanceCategory | string>
  onClose: () => void
}

// Medio de pago sugerido según la moneda
const methodFor = (c: Currency): PayMethod => (c === 'VES' ? 'pago_movil' : c === 'USDT' ? 'binance' : 'efectivo_usd')

export default function TransactionModal({
  initialKind, tx, copyOf, categories, banks, rates, settings, savingsGoals, onSubmit, onCreateCategory, onClose,
}: Props) {
  const base = tx ?? copyOf
  const activeBanks = banks.filter(b => !b.archived || b.id === base?.bank_account_id)
  const defaultBank = activeBanks.find(b => b.is_default) ?? activeBanks[0]

  const [kind,     setKind]     = useState<TxKind>(base?.kind ?? initialKind)
  const [amount,   setAmount]   = useState<number | null>(base?.amount ?? null)
  const [currency, setCurrency] = useState<Currency>(base?.currency ?? 'VES')
  const [source,   setSource]   = useState<RateSource>(base?.rate_source ?? defaultSourceFor(base?.currency ?? 'VES', settings))
  const [catId,    setCatId]    = useState<string | null>(base?.category_id ?? null)
  const [date,     setDate]     = useState(tx?.date ?? localDateKey())
  const [method,   setMethod]   = useState<PayMethod>(base?.payment_method && PAY_METHODS.some(m => m.id === base.payment_method) ? base.payment_method : methodFor(base?.currency ?? 'VES'))
  const [bankId,   setBankId]   = useState<string>(base?.bank_account_id ?? defaultBank?.id ?? '')
  const [desc,     setDesc]     = useState(base?.description ?? '')
  const [goalId,   setGoalId]   = useState('')
  const [keepRate, setKeepRate] = useState(!!tx)
  const [newCat,   setNewCat]   = useState(false)
  const [error,    setError]    = useState('')
  const [saving,   setSaving]   = useState(false)

  const color = kind === 'income' ? INCOME_COLOR : EXPENSE_COLOR
  const cats  = categories.filter(c => c.kind === kind && (!c.archived || c.id === catId))
  const symbol = CURRENCY_LIST.find(c => c.id === currency)?.symbol

  // Al editar se conserva la tasa congelada mientras no cambien moneda ni tasa
  const canKeep = !!tx && tx.currency === currency && tx.rate_source === source
  const frozen  = useMemo(
    () => (canKeep && keepRate && tx ? { rate: tx.rate, usd_rate: tx.usd_rate } : undefined),
    [canKeep, keepRate, tx],
  )
  const conv: Converted | string | null = useMemo(() => {
    if (!amount || amount <= 0) return null
    if (frozen) {
      const ves = currency === 'VES' ? round2(amount) : round2(amount * frozen.rate)
      const usd = currency === 'USD' || currency === 'USDT' ? round2(amount) : round2(ves / frozen.usd_rate)
      return { ...frozen, amount_ves: ves, amount_usd: usd }
    }
    return convert(amount, currency, source, rates, settings)
  }, [amount, currency, source, rates, settings, frozen])

  function changeCurrency(c: Currency) {
    setCurrency(c)
    setSource(defaultSourceFor(c, settings))
    if (!tx) setMethod(methodFor(c))
  }

  function changeKind(k: TxKind) {
    setKind(k)
    if (catId && categories.find(c => c.id === catId)?.kind !== k) setCatId(null)
    if (k === 'income') setGoalId('')
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!amount || amount <= 0) { setError('Escribe un monto mayor que cero.'); return }
    if (typeof conv === 'string') { setError(conv); return }
    if (!conv) return
    if (!date) { setError('Elige la fecha.'); return }
    const linkBank = isBankMethod(method) && bankId ? bankId : null
    setSaving(true)
    const err = await onSubmit({
      tx: {
        kind, amount: round2(amount), currency, rate_source: source, ...conv,
        category_id: catId, description: desc.trim() || null, date, payment_method: method,
        savings_goal_id: tx?.savings_goal_id ?? (goalId || null),
        bank_account_id: linkBank,
      },
      goalId: !tx && goalId ? goalId : null,
    })
    setSaving(false)
    if (err) setError(err)
  }

  // En Bs, la tasa elegida es la que congela su valor en $
  const sourceOptions: RateSource[] = currency === 'EUR' ? ['bcv_eur', 'custom'] : ['bcv_usd', 'binance', 'custom']
  const title = tx ? 'Editar movimiento' : copyOf ? 'Duplicar movimiento' : kind === 'income' ? 'Nuevo ingreso' : 'Nuevo gasto'
  const showBank = isBankMethod(method)

  return (
    <>
      <Modal title={title} icon={kind === 'income' ? <ArrowUpRight size={17} /> : <ArrowDownRight size={17} />} color={color} onClose={onClose} maxWidth={580}>
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <Segmented value={kind} onChange={changeKind} color={color} options={[
            { id: 'expense', label: 'Gasto' }, { id: 'income', label: 'Ingreso' },
          ]} />

          <div>
            <span style={fieldLabel}>MONEDA</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '6px' }}>
              {CURRENCY_LIST.map(c => (
                <button key={c.id} type="button" onClick={() => changeCurrency(c.id)} aria-pressed={currency === c.id} style={{
                  padding: '8px 4px', borderRadius: 'var(--radius-sm)', cursor: 'pointer', fontSize: '12px',
                  fontWeight: currency === c.id ? 600 : 500,
                  background: currency === c.id ? `${color}1f` : 'transparent',
                  border: `1px solid ${currency === c.id ? `${color}88` : 'var(--border)'}`,
                  color: currency === c.id ? color : 'var(--muted)',
                }}>{c.symbol} {c.label}</button>
              ))}
            </div>
          </div>

          <div>
            <label style={fieldLabel} htmlFor="fin-amount">MONTO</label>
            <MoneyInput id="fin-amount" autoFocus big value={amount} onChange={setAmount} prefix={symbol} />
            <RateHint amount={amount} currency={currency} source={source} rates={rates} settings={settings} color={color} fixed={frozen} />
          </div>

          <div>
            <span style={fieldLabel}>{currency === 'VES' ? 'TASA PARA CONGELAR SU VALOR EN $' : 'TASA A USAR'}</span>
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
            <p style={{ margin: '6px 0 0', fontSize: '11px', color: 'var(--muted)', display: 'flex', gap: '5px', alignItems: 'center' }}>
              <Lock size={11} /> La tasa queda guardada con el movimiento: tus reportes muestran los montos exactos que registraste.
            </p>
          </div>

          {tx && canKeep && (
            <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '12px', color: 'var(--muted)', cursor: 'pointer' }}>
              <input type="checkbox" checked={keepRate} onChange={e => setKeepRate(e.target.checked)} />
              Mantener la tasa congelada ({fmtRate(tx.currency === 'VES' ? tx.usd_rate : tx.rate)} Bs)
            </label>
          )}

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={fieldLabel}>CATEGORÍA</span>
              <button type="button" onClick={() => setNewCat(true)} style={{
                display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'none', border: 'none',
                color, fontSize: '12px', fontWeight: 600, cursor: 'pointer', marginBottom: '6px',
              }}>
                <Plus size={13} /> Nueva categoría
              </button>
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {cats.map(c => (
                <Chip key={c.id} active={catId === c.id} color={c.color} onClick={() => setCatId(catId === c.id ? null : c.id)}>
                  <span>{c.icon}</span> {c.name}
                </Chip>
              ))}
              {cats.length === 0 && <span style={{ fontSize: '12px', color: 'var(--muted)' }}>Aún no hay categorías de este tipo: crea una.</span>}
            </div>
          </div>

          <div>
            <span style={fieldLabel}>MEDIO DE PAGO</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(118px, 1fr))', gap: '6px' }}>
              {PAY_METHODS.map(m => (
                <button key={m.id} type="button" onClick={() => setMethod(m.id)} aria-pressed={method === m.id} style={{
                  display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 9px',
                  borderRadius: 'var(--radius-sm)', cursor: 'pointer', fontSize: '12px', textAlign: 'left',
                  fontWeight: method === m.id ? 600 : 500,
                  background: method === m.id ? `${m.color}1f` : 'transparent',
                  border: `1px solid ${method === m.id ? `${m.color}88` : 'var(--border)'}`,
                  color: method === m.id ? m.color : 'var(--muted)',
                }}>
                  <span>{m.icon}</span>{m.label}
                </button>
              ))}
            </div>
          </div>

          {showBank && (
            <div>
              <label style={fieldLabel} htmlFor="fin-bank">CUENTA DE BANCO</label>
              {activeBanks.length ? (
                <select id="fin-bank" value={bankId} onChange={e => setBankId(e.target.value)} style={fieldInput}>
                  <option value="">Sin vincular a un banco</option>
                  {activeBanks.map(b => <option key={b.id} value={b.id}>🏦 {b.name}{b.bank ? ` · ${b.bank}` : ''} ({b.currency === 'VES' ? 'Bs' : '$'})</option>)}
                </select>
              ) : (
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted)' }}>Agrega tu banco en la pestaña <strong>Banco</strong> para que este movimiento mueva su saldo.</p>
              )}
              {bankId && (
                <p style={{ margin: '6px 0 0', fontSize: '11px', color: 'var(--muted)' }}>
                  {kind === 'income' ? 'Se sumará al' : 'Se restará del'} saldo de esta cuenta.
                </p>
              )}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '6px' }}>
            <label style={fieldLabel} htmlFor="fin-date">FECHA</label>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input id="fin-date" type="date" value={date} max={localDateKey()} onChange={e => setDate(e.target.value)}
                style={{ ...fieldInput, colorScheme: 'dark', width: 'auto', flex: '1 1 150px' }} />
              <Chip active={date === localDateKey()} color={color} onClick={() => setDate(localDateKey())}>Hoy</Chip>
              <Chip active={date === daysAgoKey(1)} color={color} onClick={() => setDate(daysAgoKey(1))}>Ayer</Chip>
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

      {newCat && (
        <CategoryModal
          kind={kind} lockKind
          usedColors={categories.filter(c => c.kind === kind).map(c => c.color)}
          onClose={() => setNewCat(false)}
          onSubmit={async c => {
            const r = await onCreateCategory(c)
            if (typeof r === 'string') return r
            setCatId(r.id)
            setNewCat(false)
            return null
          }}
        />
      )}
    </>
  )
}
