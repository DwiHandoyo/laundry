/**
 * Kartu stempel: setiap pesanan SELESAI (total > 0, layanan apa pun) = 1 stempel.
 * Setiap 10 stempel = 1 hadiah, yang ditukar pelanggan dengan salah satu:
 *  - gratis 1 pasang Deep Clean (item berkode LOYALTY_SERVICE_CODE, lewat `freeQuantity`), atau
 *  - voucher Rp50.000 yang memotong tagihan pesanan (lewat `voucherCount`).
 */
export const LOYALTY_SERVICE_CODE = 'SHOE_WASH_DEEP'
export const LOYALTY_STAMPS_PER_REWARD = 10
export const LOYALTY_VOUCHER_VALUE = 50_000

export interface LoyaltyStatus {
  /** Stempel yang sedang dikumpulkan menuju hadiah berikutnya (0..9). */
  stamps: number
  target: number
  /** Hadiah yang sudah didapat tapi belum ditukar. */
  rewardsAvailable: number
  earnedStamps: number
  redeemedRewards: number
  /** Nama layanan Deep Clean organisasi; null bila tidak ada (hanya voucher yang bisa dipakai). */
  freeServiceName: string | null
  voucherValue: number
}

/**
 * Hadiah yang dipakai di pesanan yang belum selesai sudah dihitung "terpakai",
 * jadi hadiah yang sama tidak bisa dipakai di dua pesanan sekaligus.
 */
export function computeLoyaltyStatus(
  earnedStamps: number,
  redeemedRewards: number,
  freeServiceName: string | null,
): LoyaltyStatus {
  const rewardsEarned = Math.floor(earnedStamps / LOYALTY_STAMPS_PER_REWARD)
  return {
    stamps: earnedStamps % LOYALTY_STAMPS_PER_REWARD,
    target: LOYALTY_STAMPS_PER_REWARD,
    rewardsAvailable: Math.max(0, rewardsEarned - redeemedRewards),
    earnedStamps,
    redeemedRewards,
    freeServiceName,
    voucherValue: LOYALTY_VOUCHER_VALUE,
  }
}

/** Potongan voucher tidak boleh melebihi tagihan yang tersisa; sisanya hangus. */
export function voucherDiscountFor(voucherCount: number, payableBeforeVoucher: number): number {
  return Math.max(0, Math.min(voucherCount * LOYALTY_VOUCHER_VALUE, payableBeforeVoucher))
}

/**
 * Kode kartu pelanggan untuk halaman publik /kartu/:kode.
 * 10 karakter dari 32 simbol tanpa yang mirip (0/O, 1/I) = 50 bit acak: tidak bisa ditebak,
 * tapi masih bisa diketik dari nota. Disimpan tanpa tanda hubung; ditampilkan XXXXX-XXXXX.
 */
export const CARD_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export const CARD_CODE_LENGTH = 10

/** Huruf kecil, spasi, dan tanda hubung diabaikan; null bila bentuknya tidak mungkin kode. */
export function normalizeCardCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, '')
  if (code.length !== CARD_CODE_LENGTH) return null
  for (const ch of code) if (!CARD_CODE_ALPHABET.includes(ch)) return null
  return code
}

export function formatCardCode(code: string): string {
  return `${code.slice(0, 5)}-${code.slice(5)}`
}
