import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { LoyaltyStatus } from '@laundry/shared'
import { PrismaService } from '../../prisma/prisma.service'
import { LoyaltyService } from '../loyalty/loyalty.service'

export const CARD_PAGE_ORDER_LIMIT = 50

export interface CardPageData {
  organization: { name: string; address: string | null; phone: string | null; logoDataUri: string | null }
  customer: { name: string }
  loyalty: LoyaltyStatus
  orderCount: number
  orders: Array<{
    orderNumber: string
    status: string
    paymentStatus: string
    receivedAt: Date
    completedAt: Date | null
    total: number
    voucherDiscount: number
    items: Array<{ serviceName: string; quantity: number; freeQuantity: number }>
  }>
  timeZone: string
}

/**
 * Data untuk halaman publik. Sengaja minimal: tidak ada nomor HP, catatan,
 * nama staff, atau data biaya — hanya yang memang milik pelanggan itu sendiri.
 */
@Injectable()
export class CardPageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly loyalty: LoyaltyService,
    private readonly config: ConfigService,
  ) {}

  async findByCode(code: string): Promise<CardPageData | null> {
    const customer = await this.prisma.customer.findUnique({
      where: { cardCode: code },
      select: {
        id: true,
        name: true,
        organizationId: true,
        organization: {
          select: { name: true, address: true, phone: true, logo: { select: { data: true, mimeType: true } } },
        },
      },
    })
    if (!customer) return null

    const where = { organizationId: customer.organizationId, customerId: customer.id }
    const [loyalty, orderCount, orders] = await Promise.all([
      this.loyalty.statusFor(customer.organizationId, customer.id),
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        orderBy: { receivedAt: 'desc' },
        take: CARD_PAGE_ORDER_LIMIT,
        select: {
          orderNumber: true,
          status: true,
          paymentStatus: true,
          receivedAt: true,
          completedAt: true,
          total: true,
          voucherDiscount: true,
          items: {
            orderBy: { createdAt: 'asc' },
            select: { serviceName: true, quantity: true, freeQuantity: true },
          },
        },
      }),
    ])

    const { logo } = customer.organization
    return {
      organization: {
        name: customer.organization.name,
        address: customer.organization.address,
        phone: customer.organization.phone,
        logoDataUri: logo ? `data:${logo.mimeType};base64,${Buffer.from(logo.data).toString('base64')}` : null,
      },
      customer: { name: customer.name },
      loyalty,
      orderCount,
      orders,
      timeZone: this.config.getOrThrow<string>('APP_TIMEZONE'),
    }
  }
}
