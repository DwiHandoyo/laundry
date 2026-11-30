import type { OrderStatus } from '@laundry/shared'

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value)
}

export function formatTanggal(value: string): string {
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' }).format(new Date(value))
}

export function formatTanggalJam(value: string): string {
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(
    new Date(value),
  )
}

export function formatJam(value: string): string {
  return new Intl.DateTimeFormat('id-ID', { timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(value))
}

/** "5 Oktober 2026" — judul kelompok per hari. */
export function formatTanggalPanjang(value: string): string {
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(new Date(value))
}

/** Kunci hari "2026-10-05" menurut WIB, supaya pesanan malam tidak jatuh ke tanggal UTC. */
export function dayKey(value: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(value),
  )
}

/** Tanggal hari ini menurut WIB, "YYYY-MM-DD". */
export const todayKey = (): string => dayKey(new Date().toISOString())

/** Geser tanggal kalender "YYYY-MM-DD" sebanyak n hari. */
export function shiftDay(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Validasi tanggal kalender "YYYY-MM-DD" yang benar-benar ada. */
export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  return shiftDay(value, 0) === value
}

/** Pesanan terlambat: masih aktif dan lewat estimasi selesai. */
export function isOverdue(status: OrderStatus, estimatedDoneAt: string): boolean {
  if (status === 'COMPLETED' || status === 'CANCELLED') return false
  return new Date(estimatedDoneAt).getTime() < Date.now()
}

/** Ambil hanya digit dari input angka; kosong menjadi 0. */
export function parseAmount(text: string): number {
  const digits = text.replace(/\D/g, '')
  return digits ? Number(digits) : 0
}
