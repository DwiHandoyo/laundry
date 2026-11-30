import ExcelJS from 'exceljs'
import type {
  CashbookEntry,
  CashbookResponse,
  ExpenseCategory,
  PaymentMethod,
  ProfitReportResponse,
} from '@laundry/shared'

/**
 * Label Bahasa Indonesia untuk file Excel. Sengaja salinan dari i18n mobile:
 * file dibuat di server, dan paket shared tidak memuat teks tampilan.
 */
const EXPENSE_LABELS: Record<ExpenseCategory, string> = {
  SUPPLIES: 'Bahan & Sabun',
  SALARY: 'Gaji',
  RENT: 'Sewa',
  UTILITIES: 'Listrik & Air',
  EQUIPMENT: 'Peralatan',
  TRANSPORT: 'Transport',
  MARKETING: 'Promosi',
  OTHER: 'Lainnya',
}
const METHOD_LABELS: Record<PaymentMethod, string> = { CASH: 'Tunai', TRANSFER: 'Transfer' }

const RUPIAH = '"Rp"#,##0;[Red]-"Rp"#,##0'
const DATE = 'dd/mm/yyyy'
const HEADER_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1565C0' } }

export function categoryLabel(entry: CashbookEntry): string {
  if (entry.source === 'PAYMENT') return 'Pembayaran pesanan'
  if (entry.source === 'LABOR') return 'Upah karyawan'
  return entry.category ? EXPENSE_LABELS[entry.category] : 'Pengeluaran'
}

/** "2026-11-05" → Date UTC tengah malam, supaya Excel menampilkan tanggal yang sama di zona mana pun. */
const excelDate = (date: string) => new Date(`${date}T00:00:00.000Z`)

function formatPeriod(from: string, to: string): string {
  const fmt = (d: string) =>
    new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' }).format(excelDate(d))
  return from === to ? fmt(from) : `${fmt(from)} – ${fmt(to)}`
}

function styleHeader(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  row.fill = HEADER_FILL
  row.alignment = { vertical: 'middle' }
}

export async function buildCashbookWorkbook(
  organizationName: string,
  cashbook: CashbookResponse,
  profit: ProfitReportResponse,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = organizationName
  workbook.created = new Date()
  workbook.calcProperties = { fullCalcOnLoad: true }

  // ── Sheet 1: semua transaksi ───────────────────────────────────────────────
  const sheet = workbook.addWorksheet('Buku Kas', { views: [{ state: 'frozen', ySplit: 4 }] })
  sheet.columns = [
    { key: 'date', width: 12 },
    { key: 'direction', width: 9 },
    { key: 'category', width: 20 },
    { key: 'description', width: 38 },
    { key: 'order', width: 18 },
    { key: 'method', width: 10 },
    { key: 'person', width: 18 },
    { key: 'in', width: 15 },
    { key: 'out', width: 15 },
    { key: 'balance', width: 16 },
  ]
  sheet.getCell('A1').value = `Buku Kas — ${organizationName}`
  sheet.getCell('A1').font = { bold: true, size: 14 }
  sheet.getCell('A2').value = `Periode: ${formatPeriod(cashbook.from, cashbook.to)}`
  const header = sheet.getRow(4)
  header.values = ['Tanggal', 'Jenis', 'Kategori', 'Keterangan', 'No. Pesanan', 'Metode', 'Oleh', 'Masuk', 'Keluar', 'Saldo']
  styleHeader(header)

  const firstDataRow = 5
  let balance = 0
  cashbook.entries.forEach((entry, index) => {
    const rowNumber = firstDataRow + index
    const isIn = entry.direction === 'IN'
    const row = sheet.getRow(rowNumber)
    row.values = [
      excelDate(entry.date),
      isIn ? 'Masuk' : 'Keluar',
      categoryLabel(entry),
      entry.description,
      entry.order?.orderNumber ?? '',
      entry.method ? METHOD_LABELS[entry.method] : '',
      entry.person ?? '',
      isIn ? entry.amount : null,
      isIn ? null : entry.amount,
    ]
    // Saldo sebagai rumus, supaya tetap benar kalau baris diubah di Excel. `result` diisi
    // juga, karena penampil di HP (mis. pratinjau WhatsApp) tidak menghitung ulang rumus.
    balance += isIn ? entry.amount : -entry.amount
    const previous = index === 0 ? '0' : `J${rowNumber - 1}`
    row.getCell(10).value = { formula: `${previous}+N(H${rowNumber})-N(I${rowNumber})`, result: balance }
  })

  const lastDataRow = firstDataRow + cashbook.entries.length - 1
  const totalRowNumber = lastDataRow + 1
  const totalRow = sheet.getRow(totalRowNumber)
  totalRow.getCell(1).value = 'Total'
  if (cashbook.entries.length > 0) {
    totalRow.getCell(8).value = { formula: `SUM(H${firstDataRow}:H${lastDataRow})`, result: cashbook.totalIn }
    totalRow.getCell(9).value = { formula: `SUM(I${firstDataRow}:I${lastDataRow})`, result: cashbook.totalOut }
    totalRow.getCell(10).value = { formula: `H${totalRowNumber}-I${totalRowNumber}`, result: cashbook.net }
  } else {
    totalRow.getCell(8).value = 0
    totalRow.getCell(9).value = 0
    totalRow.getCell(10).value = 0
  }
  totalRow.font = { bold: true }
  totalRow.border = { top: { style: 'thin' } }

  sheet.getColumn('date').numFmt = DATE
  for (const key of ['in', 'out', 'balance']) sheet.getColumn(key).numFmt = RUPIAH
  if (cashbook.entries.length > 0) {
    sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: lastDataRow, column: 10 } }
  }

  // ── Sheet 2: ringkasan (angka yang sama dengan layar Laba Bersih) ─────────
  const summary = workbook.addWorksheet('Ringkasan')
  summary.columns = [{ width: 34 }, { width: 18 }, { width: 12 }]
  summary.getCell('A1').value = `Ringkasan — ${organizationName}`
  summary.getCell('A1').font = { bold: true, size: 14 }
  summary.getCell('A2').value = `Periode: ${formatPeriod(profit.from, profit.to)}`

  const lines: Array<[string, number | string | null, string?] | null> = [
    ['Uang masuk', profit.income],
    ['Pengeluaran', profit.expense],
    ['Upah karyawan', profit.labor],
    ['Laba bersih', profit.net],
    ['Margin', profit.marginPercent === null ? '—' : profit.marginPercent / 100, 'pct'],
    null,
    ['Uang masuk per metode', null],
    ...Object.entries(profit.incomeByMethod).map(
      ([method, amount]) => [`   ${METHOD_LABELS[method as PaymentMethod]}`, amount] as [string, number],
    ),
    null,
    ['Pengeluaran per kategori', null],
    ...profit.expenseByCategory.map((c) => [`   ${EXPENSE_LABELS[c.category]}`, c.amount] as [string, number]),
    null,
    ['Upah per karyawan', null],
    ...profit.laborByWorker.map(
      (w) => [`   ${w.worker?.name ?? 'Tanpa nama'} (${w.pairs} sepatu)`, w.amount] as [string, number],
    ),
  ]
  let rowNumber = 4
  for (const line of lines) {
    if (line) {
      const [label, value, kind] = line
      const row = summary.getRow(rowNumber)
      row.getCell(1).value = label
      if (value !== null) {
        row.getCell(2).value = value
        row.getCell(2).numFmt = kind === 'pct' ? '0.0%' : RUPIAH
      } else {
        row.font = { bold: true }
      }
      if (label === 'Laba bersih') row.font = { bold: true }
    }
    rowNumber += 1
  }
  if (profit.laborMissingItems > 0) {
    summary.getRow(rowNumber + 1).getCell(1).value =
      `Catatan: ${profit.laborMissingItems} item pesanan selesai belum diisi biaya karyawannya.`
    summary.getRow(rowNumber + 1).font = { italic: true, color: { argb: 'FFE65100' } }
  }

  return Buffer.from(await workbook.xlsx.writeBuffer())
}
