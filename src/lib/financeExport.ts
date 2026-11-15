// Exportación de reportes de Finanzas a Excel (.xlsx) y PDF con la plantilla
// de KronoMeta. Las librerías se cargan solo al exportar.
import type { BankAccount, BankAdjustment, BaseCurrency, FinanceCategory, FinanceTransaction, RatesPayload } from '@/types/finance'
import {
  RATE_LABELS, ValueOf, bankSummary, byCategory, flowSeries, fmtCurrency, fmtRate, methodLabel, totals,
} from '@/lib/finance'

// Paleta del proyecto
const C = {
  bg: '0A0E1A', surface: '131829', border: '1F2937', accent: '00E0A4', cyan: '00F5FF',
  green: '00FF88', red: 'FF3860', amber: 'FFB800', text: 'F1F5F9', muted: '94A3B8',
}
const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)]

export interface ExportInput {
  txs: FinanceTransaction[]           // ya filtrados
  categories: FinanceCategory[]
  banks: BankAccount[]
  adjustments: BankAdjustment[]
  allTxs: FinanceTransaction[]        // para el saldo de los bancos
  valueOf: ValueOf
  base: BaseCurrency
  rates: RatesPayload | null
  periodLabel: string
  filtersLabel: string
  customLabel: string
}

const fmtDate = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' }) }
const fileStamp = () => new Date().toISOString().slice(0, 10)
// Las fuentes estándar del PDF no tienen emojis: se quitan
const clean = (s: string) => s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{2B00}-\u{2BFF}]/gu, '').replace(/−/g, '-').trim()

function rows(input: ExportInput) {
  const catMap = new Map(input.categories.map(c => [c.id, c]))
  const bankMap = new Map(input.banks.map(b => [b.id, b]))
  return [...input.txs].sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at)).map(t => {
    const c = t.category_id ? catMap.get(t.category_id) : undefined
    const rateLabel = t.rate_source === 'custom' ? input.customLabel : RATE_LABELS[t.rate_source]
    return {
      date: t.date, kind: t.kind === 'income' ? 'Ingreso' : 'Gasto',
      category: c?.name ?? 'Sin categoría', icon: c?.icon ?? '', description: t.description ?? '',
      method: methodLabel(t.payment_method), bank: t.bank_account_id ? bankMap.get(t.bank_account_id)?.name ?? '' : '',
      amount: t.amount, currency: t.currency, rateLabel,
      rate: t.currency === 'VES' ? t.usd_rate : t.rate,
      ves: t.amount_ves, usd: t.amount_usd, sign: t.kind === 'income' ? 1 : -1,
    }
  })
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ── Excel ───────────────────────────────────────────────────────────────────

export async function exportExcel(input: ExportInput) {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  wb.creator = 'KronoMeta'
  wb.created = new Date()
  const t = totals(input.txs, input.valueOf)
  const cur = input.base === 'USD' ? '$' : 'Bs.'
  const money = input.base === 'USD' ? '"$"#,##0.00' : '"Bs." #,##0.00'
  const fill = (hex: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: `FF${hex}` } })
  const font = (hex: string, extra: Record<string, unknown> = {}) => ({ name: 'Calibri', color: { argb: `FF${hex}` }, ...extra })
  const border = { style: 'thin' as const, color: { argb: `FF${C.border}` } }
  const allBorders = { top: border, left: border, bottom: border, right: border }

  type Sheet = ReturnType<typeof wb.addWorksheet>
  function banner(ws: Sheet, title: string, cols: number) {
    ws.mergeCells(1, 1, 1, cols)
    ws.mergeCells(2, 1, 2, cols)
    const a = ws.getCell(1, 1); a.value = `KRONOMETA · ${title.toUpperCase()}`
    a.font = font(C.accent, { bold: true, size: 16 }); a.fill = fill(C.bg); a.alignment = { vertical: 'middle' }
    const b = ws.getCell(2, 1); b.value = `${input.periodLabel} · ${input.filtersLabel} · Generado el ${new Date().toLocaleString('es-VE')}`
    b.font = font(C.muted, { size: 10 }); b.fill = fill(C.bg)
    ws.getRow(1).height = 30
    ws.getRow(2).height = 18
    for (let c = 1; c <= cols; c++) { ws.getCell(1, c).fill = fill(C.bg); ws.getCell(2, c).fill = fill(C.bg) }
  }
  function header(ws: Sheet, rowIdx: number, labels: string[]) {
    const r = ws.getRow(rowIdx)
    labels.forEach((l, i) => {
      const cell = r.getCell(i + 1)
      cell.value = l; cell.font = font(C.accent, { bold: true }); cell.fill = fill(C.surface); cell.border = allBorders
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    })
    r.height = 22
  }
  function zebra(ws: Sheet, from: number, to: number, cols: number) {
    for (let r = from; r <= to; r++) for (let c = 1; c <= cols; c++) {
      const cell = ws.getCell(r, c)
      cell.border = allBorders
      if ((r - from) % 2 === 1) cell.fill = fill('F3F6FA')
    }
  }

  // Resumen
  const sum = wb.addWorksheet('Resumen', { views: [{ showGridLines: false }] })
  sum.columns = [{ width: 30 }, { width: 20 }, { width: 12 }, { width: 4 }, { width: 30 }, { width: 20 }, { width: 12 }]
  banner(sum, 'Reporte financiero', 7)
  header(sum, 4, ['Indicador', `Valor (${cur})`])
  const kpis: [string, number, string][] = [
    ['Ingresos', t.income, C.green], ['Gastos', t.expense, C.red],
    ['Balance', t.balance, t.balance >= 0 ? C.green : C.red], ['Movimientos', t.count, C.bg],
  ]
  kpis.forEach(([l, v, color], i) => {
    const r = sum.getRow(5 + i)
    r.getCell(1).value = l
    r.getCell(2).value = v; r.getCell(2).numFmt = l === 'Movimientos' ? '0' : money
    r.getCell(2).font = font(color === C.bg ? '0A0E1A' : color === C.green ? '00A85A' : color === C.red ? 'D61F45' : color, { bold: true })
  })
  zebra(sum, 5, 8, 2)
  sum.getCell('A10').value = `% ahorrado de los ingresos: ${t.savingsPct}%`
  sum.getCell('A10').font = font('475569', { italic: true })
  if (input.rates) {
    sum.getCell('A11').value = `Tasas del día: BCV $ ${fmtRate(input.rates.bcv_usd)} · BCV € ${fmtRate(input.rates.bcv_eur)} · Binance ${fmtRate(input.rates.binance.avg)}`
    sum.getCell('A11').font = font('475569', { italic: true })
  }

  const exp = byCategory(input.txs, 'expense', input.categories, input.valueOf)
  const inc = byCategory(input.txs, 'income', input.categories, input.valueOf)
  header(sum, 13, ['Gastos por categoría', `Total (${cur})`, '%'])
  exp.forEach((c, i) => { const r = sum.getRow(14 + i); r.getCell(1).value = `${c.icon} ${c.name}`; r.getCell(2).value = c.value; r.getCell(2).numFmt = money; r.getCell(3).value = c.pct / 100; r.getCell(3).numFmt = '0%' })
  zebra(sum, 14, 13 + exp.length, 3)
  const r0 = sum.getRow(13)
  ;['Ingresos por fuente', `Total (${cur})`, '%'].forEach((l, i) => {
    const cell = r0.getCell(5 + i); cell.value = l; cell.font = font(C.accent, { bold: true }); cell.fill = fill(C.surface); cell.border = allBorders; cell.alignment = { horizontal: 'center' }
  })
  inc.forEach((c, i) => {
    const r = sum.getRow(14 + i)
    r.getCell(5).value = `${c.icon} ${c.name}`; r.getCell(6).value = c.value; r.getCell(6).numFmt = money; r.getCell(7).value = c.pct / 100; r.getCell(7).numFmt = '0%'
    for (let k = 5; k <= 7; k++) { r.getCell(k).border = allBorders; if (i % 2) r.getCell(k).fill = fill('F3F6FA') }
  })

  // Movimientos
  const mv = wb.addWorksheet('Movimientos', { views: [{ state: 'frozen', ySplit: 4, showGridLines: false }] })
  const mvCols = ['Fecha', 'Tipo', 'Categoría', 'Descripción', 'Medio de pago', 'Banco', 'Monto', 'Moneda', 'Tasa usada', 'Tasa (Bs)', 'Monto Bs', 'Monto $']
  mv.columns = [12, 10, 20, 32, 16, 18, 14, 9, 14, 12, 16, 14].map(width => ({ width }))
  banner(mv, 'Movimientos', mvCols.length)
  header(mv, 4, mvCols)
  const data = rows(input)
  data.forEach((d, i) => {
    const r = mv.getRow(5 + i)
    r.values = [fmtDate(d.date), d.kind, d.category, d.description, d.method, d.bank, d.amount * d.sign, d.currency, d.rateLabel, d.rate, d.ves * d.sign, d.usd * d.sign]
    ;[7, 11, 12].forEach(c => { r.getCell(c).numFmt = '#,##0.00;[Red]-#,##0.00'; r.getCell(c).font = font(d.sign > 0 ? '00A85A' : 'D61F45') })
    r.getCell(10).numFmt = '#,##0.00'
    r.getCell(2).font = font(d.sign > 0 ? '00A85A' : 'D61F45', { bold: true })
  })
  zebra(mv, 5, 4 + data.length, mvCols.length)
  const totalRow = mv.getRow(5 + data.length)
  totalRow.getCell(10).value = 'TOTAL'
  totalRow.getCell(11).value = { formula: `SUM(K5:K${4 + data.length})` }
  totalRow.getCell(12).value = { formula: `SUM(L5:L${4 + data.length})` }
  ;[10, 11, 12].forEach(c => { const cell = totalRow.getCell(c); cell.font = font(C.accent, { bold: true }); cell.fill = fill(C.bg); cell.numFmt = '#,##0.00' })
  if (data.length) mv.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + data.length, column: mvCols.length } }

  // Flujo mensual
  const fl = wb.addWorksheet('Flujo mensual', { views: [{ showGridLines: false }] })
  fl.columns = [{ width: 16 }, { width: 18 }, { width: 18 }, { width: 18 }]
  banner(fl, 'Flujo mensual', 4)
  header(fl, 4, ['Mes', `Ingresos (${cur})`, `Gastos (${cur})`, `Balance (${cur})`])
  const flow = flowSeries(input.txs, input.valueOf, 'month')
  flow.forEach((p, i) => {
    const r = fl.getRow(5 + i)
    r.values = [p.label, p.income, p.expense, p.balance]
    for (let c = 2; c <= 4; c++) r.getCell(c).numFmt = money
    r.getCell(4).font = font(p.balance >= 0 ? '00A85A' : 'D61F45', { bold: true })
  })
  zebra(fl, 5, 4 + flow.length, 4)

  // Bancos
  const active = input.banks.filter(b => !b.archived)
  if (active.length) {
    const bk = wb.addWorksheet('Bancos', { views: [{ showGridLines: false }] })
    bk.columns = [{ width: 24 }, { width: 22 }, { width: 9 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 18 }]
    banner(bk, 'Bancos', 8)
    header(bk, 4, ['Cuenta', 'Banco', 'Moneda', 'Saldo inicial', 'Ingresos', 'Gastos', 'Ajustes', 'Saldo actual'])
    active.forEach((b, i) => {
      const s = bankSummary(b, input.allTxs, input.adjustments)
      const r = bk.getRow(5 + i)
      r.values = [b.name, b.bank, b.currency === 'VES' ? 'Bs' : b.currency === 'USD' ? '$' : b.currency, b.initial_balance, s.income, s.expense, s.adjIn - s.adjOut, s.balance]
      for (let c = 4; c <= 8; c++) r.getCell(c).numFmt = '#,##0.00'
      r.getCell(8).font = font(s.balance >= 0 ? '0A0E1A' : 'D61F45', { bold: true })
    })
    zebra(bk, 5, 4 + active.length, 8)
  }

  const buf = await wb.xlsx.writeBuffer()
  download(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `kronometa-finanzas-${fileStamp()}.xlsx`)
}

// ── PDF ─────────────────────────────────────────────────────────────────────

export async function exportPdf(input: ExportInput) {
  const { jsPDF } = await import('jspdf')
  const autoTable = (await import('jspdf-autotable')).default
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const M = 36
  const t = totals(input.txs, input.valueOf)
  const fmt = (v: number) => clean(fmtCurrency(v, input.base))
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY

  // Encabezado con la identidad de KronoMeta
  doc.setFillColor(...rgb(C.bg)); doc.rect(0, 0, W, 92, 'F')
  doc.setFillColor(...rgb(C.accent)); doc.rect(0, 92, W, 3, 'F')
  doc.setTextColor(...rgb(C.accent)); doc.setFont('helvetica', 'bold'); doc.setFontSize(22)
  doc.text('KRONOMETA', M, 42)
  doc.setTextColor(...rgb(C.text)); doc.setFontSize(13); doc.text('Reporte financiero', M, 62)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...rgb(C.muted))
  doc.text(clean(`${input.periodLabel}  ·  ${input.filtersLabel}`), M, 80)
  doc.text(`Generado: ${new Date().toLocaleString('es-VE')}`, W - M, 42, { align: 'right' })
  if (input.rates) {
    doc.text(clean(`BCV $ ${fmtRate(input.rates.bcv_usd)}  ·  BCV € ${fmtRate(input.rates.bcv_eur)}  ·  Binance ${fmtRate(input.rates.binance.avg)}`), W - M, 62, { align: 'right' })
  }

  // Tarjetas de indicadores
  const kpis: [string, string, string][] = [
    ['INGRESOS', fmt(t.income), C.green], ['GASTOS', fmt(t.expense), C.red],
    ['BALANCE', fmt(t.balance), t.balance >= 0 ? C.green : C.red], ['AHORRO', `${t.savingsPct}%`, C.cyan],
  ]
  const gap = 8, bw = (W - 2 * M - gap * 3) / 4, by = 112
  kpis.forEach(([l, v, color], i) => {
    const x = M + i * (bw + gap)
    doc.setFillColor(...rgb(C.surface)); doc.roundedRect(x, by, bw, 54, 6, 6, 'F')
    doc.setFillColor(...rgb(color)); doc.rect(x, by + 10, 3, 34, 'F')
    doc.setFontSize(8); doc.setTextColor(...rgb(C.muted)); doc.text(l, x + 12, by + 20)
    doc.setFontSize(12); doc.setFont('helvetica', 'bold'); doc.setTextColor(...rgb(color)); doc.text(v, x + 12, by + 40)
    doc.setFont('helvetica', 'normal')
  })

  const tableTheme = {
    theme: 'grid' as const,
    styles: { fontSize: 8, cellPadding: 4, lineColor: rgb('E2E8F0'), lineWidth: 0.5, textColor: rgb('1E293B') },
    headStyles: { fillColor: rgb(C.surface), textColor: rgb(C.accent), fontStyle: 'bold' as const, halign: 'center' as const },
    alternateRowStyles: { fillColor: rgb('F3F6FA') },
    margin: { left: M, right: M, top: 50 },
  }
  const section = (title: string, y: number) => {
    doc.setFontSize(11); doc.setFont('helvetica', 'bold'); doc.setTextColor(...rgb(C.bg))
    doc.text(title, M, y)
    doc.setFillColor(...rgb(C.accent)); doc.rect(M, y + 4, 28, 2, 'F')
    doc.setFont('helvetica', 'normal')
    return y + 12
  }

  // Categorías lado a lado
  const exp = byCategory(input.txs, 'expense', input.categories, input.valueOf)
  const inc = byCategory(input.txs, 'income', input.categories, input.valueOf)
  let y = section('¿En qué gastas y de dónde viene tu dinero?', 196)
  const half = (W - 2 * M - 12) / 2
  autoTable(doc, {
    ...tableTheme, startY: y, margin: { left: M, right: W - M - half, top: 50 }, tableWidth: half,
    head: [['Gastos por categoría', 'Total', '%']],
    body: exp.length ? exp.map(c => [clean(c.name), fmt(c.value), `${c.pct}%`]) : [['Sin gastos', '', '']],
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right', cellWidth: 34 } },
  })
  const yLeft = lastY()
  autoTable(doc, {
    ...tableTheme, startY: y, margin: { left: M + half + 12, right: M, top: 50 }, tableWidth: half,
    head: [['Ingresos por fuente', 'Total', '%']],
    body: inc.length ? inc.map(c => [clean(c.name), fmt(c.value), `${c.pct}%`]) : [['Sin ingresos', '', '']],
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right', cellWidth: 34 } },
  })
  y = Math.max(yLeft, lastY()) + 24

  // Flujo mensual
  const flow = flowSeries(input.txs, input.valueOf, 'month')
  if (flow.length > 1) {
    if (y > H - 140) { doc.addPage(); y = 50 }
    y = section('Flujo mensual', y)
    autoTable(doc, {
      ...tableTheme, startY: y,
      head: [['Mes', 'Ingresos', 'Gastos', 'Balance']],
      body: flow.map(p => [p.label, fmt(p.income), fmt(p.expense), fmt(p.balance)]),
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right', fontStyle: 'bold' } },
    })
    y = lastY() + 24
  }

  // Bancos
  const active = input.banks.filter(b => !b.archived)
  if (active.length) {
    if (y > H - 120) { doc.addPage(); y = 50 }
    y = section('Bancos', y)
    autoTable(doc, {
      ...tableTheme, startY: y,
      head: [['Cuenta', 'Banco', 'Saldo inicial', 'Ingresos', 'Gastos', 'Ajustes', 'Saldo actual']],
      body: active.map(b => {
        const s = bankSummary(b, input.allTxs, input.adjustments)
        const c = b.currency
        const f = (v: number) => clean(fmtCurrency(v, c))
        return [clean(b.name), clean(b.bank), f(b.initial_balance), f(s.income), f(s.expense), f(s.adjIn - s.adjOut), f(s.balance)]
      }),
      columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right', fontStyle: 'bold' } },
    })
    y = lastY() + 24
  }

  // Detalle de movimientos con la tasa congelada
  if (y > H - 120) { doc.addPage(); y = 50 }
  y = section('Detalle de movimientos', y)
  const data = rows(input)
  autoTable(doc, {
    ...tableTheme, startY: y,
    styles: { ...tableTheme.styles, fontSize: 7 },
    head: [['Fecha', 'Tipo', 'Categoría', 'Descripción', 'Medio', 'Monto', 'Tasa', 'Bs', '$']],
    body: data.map(d => [
      fmtDate(d.date), d.kind, clean(d.category), clean(d.description), clean(d.method + (d.bank ? ` · ${d.bank}` : '')),
      clean(fmtCurrency(d.amount, d.currency)), clean(`${d.rateLabel} ${fmtRate(d.rate)}`),
      `${d.sign < 0 ? '-' : ''}${clean(fmtCurrency(d.ves, 'VES'))}`, `${d.sign < 0 ? '-' : ''}${clean(fmtCurrency(d.usd, 'USD'))}`,
    ]),
    columnStyles: { 5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' }, 8: { halign: 'right' } },
    didParseCell: h => {
      if (h.section === 'body' && (h.column.index === 1 || h.column.index >= 7)) {
        h.cell.styles.textColor = data[h.row.index].sign > 0 ? rgb('00A85A') : rgb('D61F45')
      }
    },
  })

  // Pie de página en todas las hojas
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFillColor(...rgb(C.bg)); doc.rect(0, H - 24, W, 24, 'F')
    doc.setFontSize(8); doc.setTextColor(...rgb(C.muted))
    doc.text('KronoMeta · Finanzas', M, H - 9)
    doc.text(`Página ${i} de ${pages}`, W - M, H - 9, { align: 'right' })
  }

  doc.save(`kronometa-finanzas-${fileStamp()}.pdf`)
}
