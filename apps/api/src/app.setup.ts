import { RequestMethod, type INestApplication } from '@nestjs/common'
import type { NestExpressApplication } from '@nestjs/platform-express'

/** Konfigurasi bersama untuk main.ts dan tes e2e, supaya keduanya tidak menyimpang. */
export function configureApp(app: INestApplication): void {
  // Render berada di belakang satu proxy: req.ip harus IP pengunjung, bukan IP proxy (untuk rate limit).
  ;(app as NestExpressApplication).set('trust proxy', 1)
  app.setGlobalPrefix('api/v1', {
    // Halaman publik pelanggan memakai link pendek /kartu/:kode.
    exclude: [
      { path: 'kartu', method: RequestMethod.GET },
      { path: 'kartu/:code', method: RequestMethod.GET },
    ],
  })
}
