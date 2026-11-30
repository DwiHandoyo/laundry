import {
  granularityFor,
  inclusiveDays,
  marginPercent,
  periodBuckets,
  previousPeriod,
} from './profit-periods'

describe('profit-periods', () => {
  it('menghitung jumlah hari secara inklusif', () => {
    expect(inclusiveDays('2026-11-01', '2026-11-30')).toBe(30)
    expect(inclusiveDays('2026-11-29', '2026-11-29')).toBe(1)
  })

  it('memakai bucket harian sampai 62 hari, selebihnya bulanan', () => {
    expect(granularityFor('2026-10-01', '2026-12-01')).toBe('day') // 62 hari
    expect(granularityFor('2026-10-01', '2026-12-02')).toBe('month') // 63 hari
  })

  describe('previousPeriod', () => {
    it('bulan penuh dibandingkan dengan bulan kalender sebelumnya', () => {
      expect(previousPeriod('2026-03-01', '2026-03-31')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
      expect(previousPeriod('2026-01-01', '2026-01-31')).toEqual({ from: '2025-12-01', to: '2025-12-31' })
    })

    it('rentang bebas dibandingkan dengan rentang sepanjang itu tepat sebelumnya', () => {
      expect(previousPeriod('2026-11-10', '2026-11-16')).toEqual({ from: '2026-11-03', to: '2026-11-09' })
      expect(previousPeriod('2026-11-29', '2026-11-29')).toEqual({ from: '2026-11-28', to: '2026-11-28' })
    })

    it('bulan berjalan yang belum selesai bukan bulan penuh', () => {
      expect(previousPeriod('2026-11-01', '2026-11-15')).toEqual({ from: '2026-10-17', to: '2026-10-31' })
    })
  })

  describe('periodBuckets', () => {
    it('mengisi setiap hari termasuk yang kosong', () => {
      expect(periodBuckets('2026-02-27', '2026-03-02', 'day')).toEqual([
        '2026-02-27',
        '2026-02-28',
        '2026-03-01',
        '2026-03-02',
      ])
    })

    it('bucket bulanan melewati pergantian tahun', () => {
      expect(periodBuckets('2026-11-15', '2027-02-03', 'month')).toEqual([
        '2026-11',
        '2026-12',
        '2027-01',
        '2027-02',
      ])
    })
  })

  it('margin null bila tidak ada pemasukan, dan bisa negatif saat rugi', () => {
    expect(marginPercent(0, 0)).toBeNull()
    expect(marginPercent(250_000, 1_000_000)).toBe(25)
    expect(marginPercent(-100_000, 300_000)).toBe(-33.3)
  })
})
