import { computeLoyaltyStatus, voucherDiscountFor } from '@laundry/shared'

describe('computeLoyaltyStatus — 10 stempel = 1 hadiah', () => {
  it('belum 10 stempel: belum ada hadiah', () => {
    expect(computeLoyaltyStatus(9, 0, 'Deep Clean')).toMatchObject({ stamps: 9, target: 10, rewardsAvailable: 0 })
  })

  it('tepat 10 stempel: kartu kembali ke 0 dan 1 hadiah', () => {
    expect(computeLoyaltyStatus(10, 0, 'Deep Clean')).toMatchObject({
      stamps: 0,
      rewardsAvailable: 1,
      voucherValue: 50_000,
    })
  })

  it('hadiah berkurang saat ditukar, dan menumpuk bila belum ditukar', () => {
    expect(computeLoyaltyStatus(23, 1, null)).toMatchObject({ stamps: 3, rewardsAvailable: 1, freeServiceName: null })
    expect(computeLoyaltyStatus(20, 2, null)).toMatchObject({ rewardsAvailable: 0 })
  })
})

describe('voucherDiscountFor — Rp50.000 per voucher, dibatasi sisa tagihan', () => {
  it('memotong penuh bila tagihan cukup', () => {
    expect(voucherDiscountFor(1, 120_000)).toBe(50_000)
    expect(voucherDiscountFor(2, 120_000)).toBe(100_000)
  })

  it('sisa voucher hangus bila tagihan lebih kecil', () => {
    expect(voucherDiscountFor(1, 35_000)).toBe(35_000)
  })
})
