'use client'

import { useState } from 'react'
import type { AccountCurrency, BankAccount, BankAdjustment, FinanceCategory, FinanceSettings, FinanceTransaction, PayMethod, RatesPayload } from '@/types/finance'
import {
  ACCOUNT_PRESETS, BankInput, BankSummary, EXPENSE_COLOR, INCOME_COLOR, PAY_METHODS, accountIcon, bankSummary, fmtCurrency, methodLabel, rateValue, txInAccount, usdSource,
} from '@/lib/finance'
import { localDateKey } from '@/lib/dates'
import Modal, { fieldInput, fieldLabel } from '@/components/savings/Modal'
import ColorPicker, { firstUnusedColor } from '@/components/ui/ColorPicker'
import Button from '@/components/ui/Button'
import { Building2, Plus, Pencil, ArrowDownToLine, ArrowUpFromLine, Star, Archive, Trash2, Database, Link2, HelpCircle } from 'lucide-react'
import MoneyInput from './MoneyInput'
import RateHint from './RateHint'
import { Chip, ErrorBox, IconButton, Segmented, cardStyle } from './ui'

const BANK_COLOR = '#4D7CFF'

export const VE_BANKS = [
  'Banco de Venezuela', 'Banesco', 'Mercantil', 'BBVA Provincial', 'BNC', 'Bancamiga', 'Banco del Tesoro',
  'Bicentenario', 'Venezolano de Crédito', 'Banco Exterior', 'Banplus', 'Bancaribe', 'BFC Fondo Común',
  'Banco Plaza', 'Sofitasa', 'Banco Activo', '100% Banco', 'Banfanb', 'Mi Banco', 'Bancrecer', 'Banco Caroní',
]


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
  onLinkTransactions: (ids: string[], account: BankAccount) => Promise<void>
  onUnlinkTransactions: (ids: string[], account: BankAccount) => Promise<void>
}

export default function BankTab(p: Props) {
  const { banks, adjustments, txs, categories, rates, settings, isMobile } = p
  const [form,   setForm]   = useState<{ bank?: BankAccount; preset?: string } | null>(null)
  const [adjust, setAdjust] = useState<{ account: BankAccount; kind: 'in' | 'out' } | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [whyId,  setWhyId]  = useState<string | null>(null)
  const [linkAsk, setLinkAsk] = useState<string | null>(null)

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
  // Cada moneda se suma por separado: los Bs nunca dependen de la tasa del día
  const byCur = new Map<AccountCurrency, number>()
  let refVes = 0
  for (const b of active) {
    const s = bankSummary(b, txs, adjustments)
    byCur.set(b.currency, (byCur.get(b.currency) ?? 0) + s.balance)
    const r = b.currency === 'USDT' || b.currency === 'USDC' ? rateValue('binance', rates, settings) ?? usdRate : usdRate
    refVes += b.currency === 'VES' ? s.balance : r ? s.balance * r : 0
  }
  const foreign = (['USD', 'USDT', 'USDC'] as AccountCurrency[]).filter(c => byCur.has(c))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <section style={{ ...cardStyle(isMobile), background: `linear-gradient(135deg, ${BANK_COLOR}18, var(--surface) 60%)`, borderColor: `${BANK_COLOR}44` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: '11px', color: BANK_COLOR, fontWeight: 600, letterSpacing: '1px' }}>SALDO EN TUS CUENTAS</div>
            <div style={{ display: 'flex', gap: isMobile ? '14px' : '28px', flexWrap: 'wrap', marginTop: '6px' }}>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--muted)' }}>Total en bolívares</div>
                <div style={{ fontSize: isMobile ? '22px' : '26px', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{fmtCurrency(byCur.get('VES') ?? 0, 'VES')}</div>
              </div>
              {foreign.length > 0 && (
                <div>
                  <div style={{ fontSize: '11px', color: 'var(--muted)' }}>Total en divisas</div>
                  {foreign.map(c => (
                    <div key={c} style={{ fontSize: isMobile ? '18px' : '20px', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{fmtCurrency(byCur.get(c) ?? 0, c)}</div>
                  ))}
                </div>
              )}
            </div>
            {usdRate && active.length > 0 && (
              <div style={{ fontSize: '11px', color: 'var(--muted)', fontFamily: 'var(--font-mono)', marginTop: '6px' }}>
                ≈ {fmtCurrency(refVes, 'VES')} · {fmtCurrency(refVes / usdRate, 'USD')} todo junto a tasa del día (solo referencial)
              </div>
            )}
          </div>
          <Button icon={<Plus size={14} />} onClick={() => setForm({})} style={{ background: BANK_COLOR, color: '#fff' }}>Agregar cuenta</Button>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '12px', fontSize: '11px', color: 'var(--muted)', alignItems: 'center' }}>
          Agregar rápido:
          {ACCOUNT_PRESETS.map(pr => (
            <button key={pr.id} type="button" onClick={() => setForm({ preset: pr.id })} style={{
              padding: '3px 9px', borderRadius: '999px', border: `1px solid ${pr.color}55`, color: pr.color,
              background: 'transparent', cursor: 'pointer', fontSize: '11px',
            }}>{pr.icon} {pr.label}</button>
          ))}
        </div>
      </section>

      {active.length === 0 && (
        <section style={{ ...cardStyle(isMobile), textAlign: 'center', color: 'var(--muted)', fontSize: '13px', lineHeight: 1.6 }}>
          <Building2 size={28} color={BANK_COLOR} style={{ marginBottom: '6px' }} /><br />
          Agrega tus cuentas con su saldo inicial: tu banco en Bs, Binance en USDT, AirTM, Zinli o Wally en $, y tu efectivo. Cada gasto o ingreso <strong>suma o resta</strong> automáticamente en la cuenta del medio de pago que uses.
        </section>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '10px', alignItems: 'start' }}>
        {active.map(b => {
          const s = bankSummary(b, txs, adjustments)
          const cur = b.currency
          const open = openId === b.id
          const unlinked = txs.filter(t => !t.bank_account_id && b.methods.includes(t.payment_method))
          const created = (b.created_at ?? '').slice(0, 10)
          const unlinkedOld = created ? unlinked.filter(t => t.date.slice(0, 10) < created) : []
          const unlinkedNew = unlinked.filter(t => !unlinkedOld.includes(t))
          return (
            <section key={b.id} style={{ ...cardStyle(isMobile), borderColor: `${b.color}55` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', minWidth: 0 }}>
                  <div style={{
                    width: '38px', height: '38px', borderRadius: '10px', flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: `${b.color}1f`, border: `1px solid ${b.color}55`, color: b.color,
                  }}><span style={{ fontSize: '18px' }}>{accountIcon(b)}</span></div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: 600, display: 'flex', gap: '6px', alignItems: 'center' }}>
                      {b.name} {b.is_default && <Star size={12} color="#FFB800" fill="#FFB800" aria-label="Predeterminada" />}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--muted)' }}>{b.bank ? `${b.bank} · ` : ''}{CUR_LABEL[b.currency]} · {b.methods.map(methodLabel).join(', ')}</div>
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
              {unlinked.length > 0 && linkAsk === b.id && (
                <div style={{ marginTop: '8px', padding: '9px 10px', borderRadius: 'var(--radius-sm)', background: '#FFB80012', border: '1px solid #FFB80055', fontSize: '12px', lineHeight: 1.5 }}>
                  <div style={{ color: 'var(--amber)' }}>
                    {unlinkedOld.length} de esos movimientos tienen fecha anterior a la creación de esta cuenta: ya podrían estar incluidos en tu saldo inicial y se contarían dos veces.
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                    {unlinkedNew.length > 0 && (
                      <Button size="sm" onClick={() => { setLinkAsk(null); p.onLinkTransactions(unlinkedNew.map(t => t.id), b) }} style={{ background: BANK_COLOR, color: '#fff' }}>
                        Vincular solo los {unlinkedNew.length} posteriores
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => { setLinkAsk(null); p.onLinkTransactions(unlinked.map(t => t.id), b) }}>Vincular todos</Button>
                    <Button size="sm" variant="ghost" onClick={() => setLinkAsk(null)}>Cancelar</Button>
                  </div>
                </div>
              )}
              {unlinked.length > 0 && linkAsk !== b.id && (
                <button type="button" onClick={() => (unlinkedOld.length ? setLinkAsk(b.id) : p.onLinkTransactions(unlinked.map(t => t.id), b))} style={{
                  display: 'flex', alignItems: 'center', gap: '6px', width: '100%', marginTop: '8px', padding: '7px 10px',
                  borderRadius: 'var(--radius-sm)', cursor: 'pointer', fontSize: '12px', textAlign: 'left',
                  background: '#FFB80012', border: '1px solid #FFB80055', color: 'var(--amber)',
                }}>
                  <Link2 size={13} /> Tienes {unlinked.length} movimiento(s) con {b.methods.map(methodLabel).join(' / ')} sin cuenta: vincularlos aquí
                </button>
              )}
              {b.currency === 'VES' && usdRate && (
                <div style={{ fontSize: '11px', color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>≈ {fmtCurrency(s.balance / usdRate, 'USD')} a tasa del día (referencial)</div>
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
              <button type="button" onClick={() => setWhyId(whyId === b.id ? null : b.id)} aria-expanded={whyId === b.id} style={{
                display: 'flex', alignItems: 'center', gap: '6px', width: '100%', marginTop: '8px', padding: '6px 2px',
                background: 'none', border: 'none', color: b.color, cursor: 'pointer', fontSize: '12px', fontWeight: 600,
              }}>
                <HelpCircle size={13} /> ¿De dónde sale este saldo? <span style={{ marginLeft: 'auto', color: 'var(--muted)' }}>{whyId === b.id ? '▲' : '▼'}</span>
              </button>

              {whyId === b.id && <Breakdown account={b} summary={s} txs={txs} adjustments={adjustments} categories={categories}
                onUnlink={ids => p.onUnlinkTransactions(ids, b)} />}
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
        <BankModal bank={form.bank} preset={form.preset} rates={rates} settings={settings}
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

// Desglose para cuadrar el saldo con el banco: saldo inicial + ingresos − gastos ± ajustes
function Breakdown({ account, summary: s, txs, adjustments, categories, onUnlink }: {
  account: BankAccount; summary: BankSummary; txs: FinanceTransaction[]; adjustments: BankAdjustment[]; categories: FinanceCategory[]
  onUnlink: (ids: string[]) => Promise<void>
}) {
  const [showAll, setShowAll] = useState(false)
  const cur = account.currency
  const f = (v: number) => fmtCurrency(v, cur)
  const catMap = new Map(categories.map(c => [c.id, c]))
  const created = (account.created_at ?? '').slice(0, 10)
  const mine = txs.filter(t => t.bank_account_id === account.id)
  const old = created ? mine.filter(t => t.date.slice(0, 10) < created) : []
  const rows = [
    ...mine.map(t => ({
      key: t.id, date: t.date.slice(0, 10), created: t.created_at, delta: (t.kind === 'income' ? 1 : -1) * txInAccount(t, account),
      title: t.description || catMap.get(t.category_id ?? '')?.name || (t.kind === 'income' ? 'Ingreso' : 'Gasto'),
      sub: `${methodLabel(t.payment_method)}${t.currency !== cur ? ` · registrado como ${fmtCurrency(t.amount, t.currency)}` : ''}`,
      old: !!created && t.date.slice(0, 10) < created,
    })),
    ...adjustments.filter(a => a.account_id === account.id).map(a => ({
      key: a.id, date: a.date.slice(0, 10), created: a.created_at, delta: (a.kind === 'in' ? 1 : -1) * a.amount,
      title: a.note || (a.kind === 'in' ? 'Ajuste de entrada' : 'Ajuste de salida'), sub: 'Ajuste manual', old: false,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.created.localeCompare(b.created))
  const withRun: (typeof rows[number] & { run: number })[] = []
  for (const r of rows) {
    const prev = withRun.length ? withRun[withRun.length - 1].run : account.initial_balance
    withRun.push({ ...r, run: Math.round((prev + r.delta) * 100) / 100 })
  }
  withRun.reverse()
  const visible = showAll ? withRun : withRun.slice(0, 30)
  const nIn = mine.filter(t => t.kind === 'income').length
  const nOut = mine.length - nIn

  const line = (label: string, value: string, color?: string, bold?: boolean) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontWeight: bold ? 700 : 400 }}>
      <span style={{ color: bold ? 'var(--text)' : 'var(--muted)' }}>{label}</span>
      <span style={{ fontFamily: 'var(--font-mono)', color: color ?? 'var(--text)' }}>{value}</span>
    </div>
  )

  return (
    <div style={{ marginTop: '4px', borderTop: '1px solid var(--border)', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {line('Saldo inicial', f(account.initial_balance))}
        {line(`+ Ingresos (${nIn})`, `+${f(s.income)}`, INCOME_COLOR)}
        {line(`− Gastos (${nOut})`, `−${f(s.expense)}`, EXPENSE_COLOR)}
        {line('+ Ajustes de entrada', `+${f(s.adjIn)}`, INCOME_COLOR)}
        {line('− Ajustes de salida', `−${f(s.adjOut)}`, EXPENSE_COLOR)}
        <div style={{ borderTop: '1px dashed var(--border)', margin: '2px 0' }} />
        {line('= Saldo', f(s.balance), s.balance < 0 ? EXPENSE_COLOR : undefined, true)}
      </div>
      <p style={{ margin: 0, fontSize: '11px', color: 'var(--muted)', lineHeight: 1.5 }}>
        {cur === 'VES'
          ? 'Cada movimiento suma o resta sus bolívares exactos: el saldo no cambia con la tasa del día.'
          : 'Los movimientos en divisas suman su monto exacto; los que registraste en Bs se pasan a la tasa congelada de ese día.'}
        {' '}Compara la columna «Saldo» con tu estado de cuenta para encontrar la diferencia.
      </p>
      {old.length > 0 && (
        <div style={{ padding: '8px 10px', borderRadius: 'var(--radius-sm)', background: '#FFB80012', border: '1px solid #FFB80055', color: 'var(--amber)', lineHeight: 1.5 }}>
          {old.length} movimiento(s) tienen fecha anterior a la creación de la cuenta ({created}). Si ya estaban incluidos en el saldo inicial, se están contando dos veces.
          <div style={{ marginTop: '6px' }}>
            <Button size="sm" variant="ghost" onClick={() => onUnlink(old.map(t => t.id))} style={{ color: 'var(--amber)', borderColor: '#FFB80077' }}>
              Desvincular esos {old.length} de la cuenta
            </Button>
          </div>
        </div>
      )}
      {withRun.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--muted)' }}>Sin movimientos en esta cuenta: el saldo es el saldo inicial.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div style={{ display: 'flex', gap: '8px', fontSize: '10px', color: 'var(--muted)', letterSpacing: '0.5px' }}>
            <span style={{ flex: 1 }}>MOVIMIENTO</span><span style={{ width: '42%', textAlign: 'right' }}>MONTO · SALDO</span>
          </div>
          {visible.map(r => {
            const [y, m, d] = r.date.split('-').map(Number)
            return (
              <div key={r.key} style={{ display: 'flex', gap: '8px', alignItems: 'center', padding: '4px 0', borderBottom: '1px solid #ffffff08' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.old ? '⚠️ ' : ''}{r.title}</div>
                  <div style={{ fontSize: '10px', color: 'var(--muted)' }}>{new Date(y, m - 1, d).toLocaleDateString('es-VE', { day: 'numeric', month: 'short', year: 'numeric' })} · {r.sub}</div>
                </div>
                <div style={{ width: '42%', textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                  <div style={{ color: r.delta >= 0 ? INCOME_COLOR : EXPENSE_COLOR }}>{r.delta >= 0 ? '+' : '−'}{f(Math.abs(r.delta))}</div>
                  <div style={{ fontSize: '10px', color: 'var(--muted)' }}>{f(r.run)}</div>
                </div>
              </div>
            )
          })}
          {!showAll && withRun.length > 30 && (
            <Button size="sm" variant="ghost" onClick={() => setShowAll(true)}>Ver los {withRun.length} movimientos</Button>
          )}
        </div>
      )}
    </div>
  )
}

function History({ account, txs, adjustments, categories, onDeleteAdjustment }: {
  account: BankAccount; txs: FinanceTransaction[]; adjustments: BankAdjustment[]; categories: FinanceCategory[]
  onDeleteAdjustment: (a: BankAdjustment) => Promise<void>
}) {
  const cur = account.currency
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

const CUR_LABEL: Record<AccountCurrency, string> = { VES: 'Bolívares', USD: 'Dólares', USDT: 'USDT', USDC: 'USDC' }
const CUR_PREFIX: Record<AccountCurrency, string> = { VES: 'Bs.', USD: '$', USDT: '₮', USDC: 'USDC' }

function BankModal({ bank, preset, rates, settings, usedColors, onSubmit, onClose }: {
  bank?: BankAccount; preset?: string; rates: RatesPayload | null; settings: FinanceSettings; usedColors: string[]
  onSubmit: (b: BankInput) => Promise<string | null>; onClose: () => void
}) {
  const start = ACCOUNT_PRESETS.find(x => x.id === preset) ?? ACCOUNT_PRESETS[0]
  const [type,     setType]     = useState(bank ? '' : start.id)
  const [name,     setName]     = useState(bank?.name ?? (start.kind === 'bank' ? '' : start.label))
  const [bankName, setBankName] = useState(bank?.bank ?? '')
  const [currency, setCurrency] = useState<AccountCurrency>(bank?.currency ?? start.currency)
  const [methods,  setMethods]  = useState<PayMethod[]>(bank?.methods ?? start.methods)
  const [initial,  setInitial]  = useState<number | null>(bank?.initial_balance ?? null)
  const [color,    setColor]    = useState(bank?.color ?? (usedColors.includes(start.color) ? firstUnusedColor(usedColors) : start.color))
  const [isDef,    setIsDef]    = useState(bank?.is_default ?? true)
  const [err,      setErr]      = useState('')
  const [saving,   setSaving]   = useState(false)
  const kind = bank?.kind ?? ACCOUNT_PRESETS.find(x => x.id === type)?.kind ?? 'bank'

  function applyPreset(id: string) {
    const pr = ACCOUNT_PRESETS.find(x => x.id === id)
    if (!pr) return
    setType(id); setCurrency(pr.currency); setMethods(pr.methods); setColor(pr.color)
    setName(pr.kind === 'bank' ? '' : pr.label)
  }

  const toggleMethod = (m: PayMethod) => setMethods(ms => (ms.includes(m) ? ms.filter(x => x !== m) : [...ms, m]))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() && !bankName.trim()) { setErr('Ponle un nombre a la cuenta.'); return }
    if (!methods.length) { setErr('Elige al menos un medio de pago que mueva esta cuenta.'); return }
    setSaving(true)
    const r = await onSubmit({
      name: name.trim() || bankName.trim(), bank: bankName.trim(), currency, initial_balance: initial ?? 0,
      color, is_default: isDef, kind, methods,
    })
    setSaving(false)
    if (r) setErr(r)
  }

  return (
    <Modal title={bank ? 'Editar cuenta' : 'Agregar cuenta'} icon={<Building2 size={17} />} color={color} onClose={onClose} maxWidth={560}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {!bank && (
          <div>
            <span style={fieldLabel}>TIPO DE CUENTA</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: '6px' }}>
              {ACCOUNT_PRESETS.map(pr => (
                <button key={pr.id} type="button" onClick={() => applyPreset(pr.id)} aria-pressed={type === pr.id} style={{
                  display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 9px', borderRadius: 'var(--radius-sm)',
                  cursor: 'pointer', fontSize: '12px', textAlign: 'left', fontWeight: type === pr.id ? 600 : 500,
                  background: type === pr.id ? `${pr.color}1f` : 'transparent',
                  border: `1px solid ${type === pr.id ? `${pr.color}88` : 'var(--border)'}`,
                  color: type === pr.id ? pr.color : 'var(--muted)',
                }}>{pr.icon} {pr.label}</button>
              ))}
            </div>
          </div>
        )}
        {kind === 'bank' && (
          <div>
            <label style={fieldLabel} htmlFor="bk-bank">BANCO</label>
            <input id="bk-bank" list="ve-banks" value={bankName} onChange={e => setBankName(e.target.value)} placeholder="Elige o escribe tu banco" style={fieldInput} />
            <datalist id="ve-banks">{VE_BANKS.map(b => <option key={b} value={b} />)}</datalist>
          </div>
        )}
        <div>
          <label style={fieldLabel} htmlFor="bk-name">NOMBRE DE LA CUENTA</label>
          <input id="bk-name" value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder={kind === 'bank' ? 'Ej.: Cuenta nómina' : 'Ej.: Binance personal'} style={fieldInput} />
        </div>
        <div>
          <span style={fieldLabel}>MONEDA DE LA CUENTA</span>
          <Segmented value={currency} onChange={setCurrency} color={color} options={(['VES', 'USD', 'USDT', 'USDC'] as AccountCurrency[]).map(c => ({ id: c, label: c === 'VES' ? 'Bs' : c === 'USD' ? '$' : c }))} />
        </div>
        <div>
          <span style={fieldLabel}>MEDIOS DE PAGO QUE MUEVEN ESTA CUENTA</span>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {PAY_METHODS.filter(m => m.id !== 'otro').map(m => (
              <Chip key={m.id} active={methods.includes(m.id)} color={m.color} onClick={() => toggleMethod(m.id)}>{m.icon} {m.label}</Chip>
            ))}
          </div>
        </div>
        <div>
          <label style={fieldLabel} htmlFor="bk-initial">SALDO INICIAL</label>
          <MoneyInput id="bk-initial" value={initial} onChange={setInitial} prefix={CUR_PREFIX[currency]} />
          <RateHint amount={initial} currency={currency} source={currency === 'USDT' || currency === 'USDC' ? 'binance' : usdSource(settings)} rates={rates} settings={settings} color={color} />
        </div>
        <div>
          <span style={fieldLabel}>COLOR</span>
          <ColorPicker value={color} onChange={setColor} usedColors={usedColors} />
        </div>
        <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '12px', cursor: 'pointer' }}>
          <input type="checkbox" checked={isDef} onChange={e => setIsDef(e.target.checked)} />
          Usarla por defecto para estos medios de pago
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
          <MoneyInput id="adj-amount" autoFocus big value={amount} onChange={setAmount} prefix={CUR_PREFIX[account.currency]} />
          <RateHint amount={amount} currency={account.currency} source={account.currency === 'USDT' || account.currency === 'USDC' ? 'binance' : usdSource(settings)} rates={rates} settings={settings} color={color} />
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
