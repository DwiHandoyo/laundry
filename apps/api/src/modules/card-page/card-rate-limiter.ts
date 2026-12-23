import { Injectable } from '@nestjs/common'

/**
 * Pembatas sederhana di memori untuk halaman publik kartu (satu instance server).
 * Kode 50 bit sudah mustahil ditebak; batas ini menambah lapisan agar percobaan
 * massal tidak membebani database.
 */
@Injectable()
export class CardRateLimiter {
  static readonly LIMIT = 30
  static readonly WINDOW_MS = 10 * 60_000
  private readonly hits = new Map<string, { count: number; resetAt: number }>()

  /** true bila permintaan boleh dilanjutkan. */
  allow(key: string, now = Date.now()): boolean {
    if (this.hits.size > 10_000) this.sweep(now)
    const entry = this.hits.get(key)
    if (!entry || entry.resetAt <= now) {
      this.hits.set(key, { count: 1, resetAt: now + CardRateLimiter.WINDOW_MS })
      return true
    }
    entry.count++
    return entry.count <= CardRateLimiter.LIMIT
  }

  private sweep(now: number): void {
    for (const [key, entry] of this.hits) if (entry.resetAt <= now) this.hits.delete(key)
  }
}
