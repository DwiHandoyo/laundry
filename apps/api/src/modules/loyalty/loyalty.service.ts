import { randomInt } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import { OrderStatus, Prisma } from '@prisma/client'
import {
  CARD_CODE_ALPHABET,
  CARD_CODE_LENGTH,
  LOYALTY_SERVICE_CODE,
  computeLoyaltyStatus,
  type LoyaltyStatus,
} from '@laundry/shared'
import { AppException } from '../../common/exceptions/app.exception'
import { PrismaService } from '../../prisma/prisma.service'

type Db = Prisma.TransactionClient | PrismaService

/**
 * Kartu stempel dihitung langsung dari riwayat pesanan — tidak ada saldo tersimpan
 * yang bisa selisih. Aturannya ada di packages/shared/src/loyalty.ts.
 */
@Injectable()
export class LoyaltyService {
  constructor(private readonly prisma: PrismaService) {}

  async statusFor(
    organizationId: string,
    customerId: string,
    db: Db = this.prisma,
  ): Promise<LoyaltyStatus> {
    const notCancelled = { organizationId, customerId, status: { not: OrderStatus.CANCELLED } }

    const [service, earnedStamps, freePairs, vouchers] = await Promise.all([
      db.service.findFirst({
        where: { organizationId, code: LOYALTY_SERVICE_CODE },
        select: { name: true },
      }),
      // 1 stempel per pesanan SELESAI yang ada tagihannya (pesanan gratis penuh tidak dihitung).
      db.order.count({
        where: { organizationId, customerId, status: OrderStatus.COMPLETED, total: { gt: 0 } },
      }),
      // Hadiah terpakai sejak pesanan dibuat; kembali lagi kalau pesanannya dibatalkan.
      db.orderItem.aggregate({ where: { order: notCancelled }, _sum: { freeQuantity: true } }),
      db.order.aggregate({ where: notCancelled, _sum: { voucherCount: true } }),
    ])

    const redeemed = (freePairs._sum.freeQuantity ?? 0) + (vouchers._sum.voucherCount ?? 0)
    return computeLoyaltyStatus(earnedStamps, redeemed, service?.name ?? null)
  }

  /** Kode kartu pelanggan; dibuat saat pertama kali dibutuhkan. */
  async ensureCardCode(organizationId: string, customerId: string): Promise<string> {
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, organizationId },
      select: { cardCode: true },
    })
    if (!customer) throw new AppException('RESOURCE_NOT_FOUND')
    if (customer.cardCode) return customer.cardCode
    return this.assignCardCode(customerId, true)
  }

  /** Ganti kode (mis. link sudah tersebar ke orang lain); link lama langsung tidak berlaku. */
  async rotateCardCode(organizationId: string, customerId: string): Promise<string> {
    const found = await this.prisma.customer.count({ where: { id: customerId, organizationId } })
    if (found === 0) throw new AppException('RESOURCE_NOT_FOUND')
    return this.assignCardCode(customerId, false)
  }

  /**
   * onlyIfEmpty mencegah dua request bersamaan menimpa kode satu sama lain:
   * yang kalah membaca kode milik pemenang.
   */
  private async assignCardCode(customerId: string, onlyIfEmpty: boolean): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateCardCode()
      try {
        const { count } = await this.prisma.customer.updateMany({
          where: { id: customerId, ...(onlyIfEmpty ? { cardCode: null } : {}) },
          data: { cardCode: code },
        })
        if (count === 1) return code
        const current = await this.prisma.customer.findUniqueOrThrow({
          where: { id: customerId },
          select: { cardCode: true },
        })
        if (current.cardCode) return current.cardCode
      } catch (error) {
        // Tabrakan kode (peluangnya ~0) — coba kode lain.
        if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error
      }
    }
    throw new AppException('INTERNAL_ERROR')
  }

  /** Kunci baris pelanggan supaya dua pesanan bersamaan tidak memakai hadiah yang sama. */
  async lockCustomer(tx: Prisma.TransactionClient, customerId: string): Promise<void> {
    await tx.$queryRaw`SELECT 1 FROM "customers" WHERE "id" = ${customerId}::uuid FOR UPDATE`
  }
}

export function generateCardCode(): string {
  let code = ''
  for (let i = 0; i < CARD_CODE_LENGTH; i++) code += CARD_CODE_ALPHABET[randomInt(CARD_CODE_ALPHABET.length)]
  return code
}
