import type { LOGO_MIME_TYPES } from '@laundry/shared'

type LogoMimeType = (typeof LOGO_MIME_TYPES)[number]

/**
 * Tentukan jenis gambar dari byte awalnya (magic number), bukan dari Content-Type
 * kiriman client — yang bisa diisi apa saja. Selain PNG/JPEG/WebP hasilnya null.
 */
export function detectLogoMimeType(data: Buffer): LogoMimeType | null {
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png'
  }
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    data.length >= 12 &&
    data.subarray(0, 4).toString('ascii') === 'RIFF' &&
    data.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp'
  }
  return null
}
