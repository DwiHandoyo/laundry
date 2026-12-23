import { formatCardCode } from '@laundry/shared'

const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'

/** Halaman kartu dilayani server yang sama dengan API, tapi di luar prefix /api/v1. */
export const cardPageOrigin = apiUrl.replace(/\/api\/v1\/?$/, '')

export function cardUrl(code: string): string {
  return `${cardPageOrigin}/kartu/${code}`
}

/** wa.me butuh nomor internasional tanpa '+', mis. 6281234567890. */
export function whatsappUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '').replace(/^0/, '62')
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
}

export function cardShareMessage(customerName: string, organizationName: string | undefined, code: string): string {
  return [
    `Halo ${customerName}, berikut kartu stempel dan riwayat pesanan Anda${organizationName ? ` di ${organizationName}` : ''}:`,
    cardUrl(code),
    '',
    `Kode kartu: ${formatCardCode(code)}`,
    'Mohon tidak dibagikan ke orang lain.',
  ].join('\n')
}
