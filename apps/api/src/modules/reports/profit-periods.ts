/**
 * Aritmetika tanggal kalender untuk laporan laba. Semua input/output berupa string
 * "YYYY-MM-DD" (atau "YYYY-MM" untuk bucket bulanan), dihitung di UTC supaya
 * tidak terpengaruh zona waktu server.
 */

/** Rentang lebih panjang dari ini ditampilkan per bulan, bukan per hari. */
export const DAILY_SERIES_MAX_DAYS = 62

const DAY_MS = 86_400_000

const parse = (date: string) => Date.parse(`${date}T00:00:00.000Z`)
const format = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** Jumlah hari inklusif: 2026-11-01..2026-11-30 → 30. */
export function inclusiveDays(from: string, to: string): number {
  return Math.round((parse(to) - parse(from)) / DAY_MS) + 1
}

export function granularityFor(from: string, to: string): 'day' | 'month' {
  return inclusiveDays(from, to) <= DAILY_SERIES_MAX_DAYS ? 'day' : 'month'
}

/**
 * Periode pembanding dengan panjang yang sama, tepat sebelum `from`.
 * Satu bulan kalender penuh dibandingkan dengan bulan kalender sebelumnya
 * (bukan "30 hari sebelumnya"), karena itulah yang dimaksud pemilik usaha.
 */
export function previousPeriod(from: string, to: string): { from: string; to: string } {
  if (isFullMonth(from, to)) {
    const [y, m] = from.split('-').map(Number)
    const prevStart = Date.UTC(y, m - 2, 1)
    const prevEnd = Date.UTC(y, m - 1, 0)
    return { from: format(prevStart), to: format(prevEnd) }
  }
  const length = inclusiveDays(from, to)
  const prevTo = parse(from) - DAY_MS
  return { from: format(prevTo - (length - 1) * DAY_MS), to: format(prevTo) }
}

function isFullMonth(from: string, to: string): boolean {
  const [y, m, d] = from.split('-').map(Number)
  if (d !== 1) return false
  return to === format(Date.UTC(y, m, 0))
}

/** Semua bucket dalam rentang, termasuk yang kosong, supaya grafik tidak bolong. */
export function periodBuckets(from: string, to: string, granularity: 'day' | 'month'): string[] {
  const buckets: string[] = []
  if (granularity === 'day') {
    for (let ms = parse(from); ms <= parse(to); ms += DAY_MS) buckets.push(format(ms))
    return buckets
  }
  let [y, m] = from.split('-').map(Number)
  const last = to.slice(0, 7)
  for (;;) {
    const key = `${y}-${String(m).padStart(2, '0')}`
    buckets.push(key)
    if (key >= last) break
    m += 1
    if (m > 12) {
      m = 1
      y += 1
    }
  }
  return buckets
}

/** Laba ÷ pemasukan dalam persen, 1 desimal. null bila tidak ada pemasukan (tak terdefinisi). */
export function marginPercent(net: number, income: number): number | null {
  if (income <= 0) return null
  return Math.round((net / income) * 1000) / 10
}
