import { Controller, Get, Param, Query, Req, Res } from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'
import type { Request, Response } from 'express'
import { normalizeCardCode } from '@laundry/shared'
import { Public } from '../../common/decorators/public.decorator'
import { CardRateLimiter } from './card-rate-limiter'
import { renderCardPage, renderCodeForm } from './card-page.html'
import { CardPageService } from './card-page.service'

/**
 * Halaman publik untuk pelanggan: /kartu (isi kode) dan /kartu/:kode.
 * Dilayani di luar prefix /api/v1 (lihat app.setup.ts) supaya link-nya pendek.
 */
@ApiExcludeController()
@Public()
@Controller('kartu')
export class CardPageController {
  constructor(
    private readonly cards: CardPageService,
    private readonly limiter: CardRateLimiter,
  ) {}

  @Get()
  form(@Query('kode') kode: string | undefined, @Res() res: Response): void {
    if (kode !== undefined) {
      const code = normalizeCardCode(String(kode))
      if (!code) return this.send(res, 400, renderCodeForm('Kode tidak valid. Periksa kembali kode di nota Anda.'))
      return res.redirect(303, `/kartu/${code}`)
    }
    this.send(res, 200, renderCodeForm())
  }

  @Get(':code')
  async card(@Param('code') raw: string, @Req() req: Request, @Res() res: Response): Promise<void> {
    if (!this.limiter.allow(req.ip ?? 'unknown')) {
      res.setHeader('Retry-After', String(CardRateLimiter.WINDOW_MS / 1000))
      return this.send(res, 429, renderCodeForm('Terlalu banyak percobaan. Coba lagi beberapa menit lagi.'))
    }
    const code = normalizeCardCode(raw)
    const data = code ? await this.cards.findByCode(code) : null
    if (!code || !data) {
      return this.send(res, 404, renderCodeForm('Kode tidak ditemukan. Periksa kembali kode di nota Anda.'))
    }
    this.send(res, 200, renderCardPage(data, code))
  }

  private send(res: Response, status: number, html: string): void {
    res
      .status(status)
      .setHeader('Content-Type', 'text/html; charset=utf-8')
      // Berisi data pribadi: jangan disimpan cache bersama, diindeks, atau dibocorkan lewat Referer.
      .setHeader('Cache-Control', 'no-store')
      .setHeader('X-Robots-Tag', 'noindex, nofollow')
      .setHeader('Referrer-Policy', 'no-referrer')
      .setHeader('X-Content-Type-Options', 'nosniff')
      .setHeader(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      )
      .send(html)
  }
}
