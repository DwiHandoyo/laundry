import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Prisma } from '@prisma/client'
import {
  LOYALTY_SERVICE_CODE,
  OrderStatus,
  Role,
  type CreateOrderInput,
  type OrderDailyCountsResponse,
  type OrderResponse,
  type OrderSummaryResponse,
  type Paginated,
  type PaymentResponse,
  type QueryOrderDailyCountsInput,
  type QueryOrdersInput,
  type RecordPaymentInput,
  type SetItemLaborInput,
  type UpdateOrderStatusInput,
} from '@laundry/shared'
import type { AuthUser } from '../../common/decorators/current-user.decorator'
import { AppException } from '../../common/exceptions/app.exception'
import { zonedDateString, zonedDayRange } from '../../common/utils/date'
import { normalizePhone } from '../../common/utils/phone'
import { PrismaService } from '../../prisma/prisma.service'
import { LoyaltyService } from '../loyalty/loyalty.service'
import { OrderNumberService } from './order-number.service'
import {
  assertAllServicesActive,
  assertAllServicesFound,
  buildOrderItems,
  calculateEstimatedDoneAt,
  calculateOrderTotals,
  derivePaymentStatus,
} from './order-pricing'
import { assertTransitionAllowed, isFinalStatus } from './order-status.rules'
import {
  ORDER_FULL_INCLUDE,
  ORDER_SUMMARY_INCLUDE,
  toOrderResponse,
  toOrderSummaryResponse,
} from './orders.mapper'

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orderNumberService: OrderNumberService,
    private readonly config: ConfigService,
    private readonly loyalty: LoyaltyService,
  ) {}

  /**
   * Satu-satunya jalur pembuatan pesanan. Seluruhnya dalam satu transaksi,
   * sehingga tidak mungkin ada Order tanpa OrderItem atau tanpa riwayat status.
   */
  async create(dto: CreateOrderInput, currentUser: AuthUser): Promise<OrderResponse> {
    if (dto.items.length === 0) throw new AppException('ORDER_EMPTY_ITEMS')
    if (dto.discount > 0 && currentUser.role !== Role.OWNER) {
      throw new AppException('FORBIDDEN_ROLE', { field: 'discount' })
    }
    const hasLabor = dto.items.some((i) => i.laborCost != null || i.workerId != null)
    if (hasLabor && currentUser.role !== Role.OWNER) {
      throw new AppException('FORBIDDEN_ROLE', { field: 'items.laborCost' })
    }

    const { organizationId } = currentUser
    const order = await this.prisma.$transaction(async (tx) => {
      const customerId = await this.resolveCustomer(tx, organizationId, dto)

      // Harga SELALU dari database, tidak pernah dari client. Layanan organisasi lain
      // tidak ikut terbaca, sehingga ditolak assertAllServicesFound sebagai tidak ditemukan.
      const services = await tx.service.findMany({
        where: { id: { in: dto.items.map((i) => i.serviceId) }, organizationId },
      })
      assertAllServicesFound(services, dto.items)
      assertAllServicesActive(services)
      await this.assertLoyaltyRedemption(tx, organizationId, customerId, dto, services)

      await this.assertWorkersInOrganization(
        tx,
        organizationId,
        dto.items.map((i) => i.workerId),
      )

      // buildOrderItems menjaga urutan input, jadi indeks item sejajar dengan dto.items.
      const items = buildOrderItems(dto.items, services).map((item, index) => ({
        ...item,
        laborCost: dto.items[index].laborCost ?? null,
        workerId: dto.items[index].workerId ?? null,
      }))
      const totals = calculateOrderTotals(items, dto.discount, dto.voucherCount ?? 0)
      const receivedAt = new Date()
      const estimatedDoneAt = calculateEstimatedDoneAt(services, receivedAt)

      const orderNumber = await this.orderNumberService.next(tx, organizationId, receivedAt)

      return tx.order.create({
        data: {
          organizationId,
          orderNumber,
          customerId,
          createdById: currentUser.id,
          status: OrderStatus.RECEIVED,
          paymentStatus: derivePaymentStatus(0, totals.total),
          subtotal: totals.subtotal,
          discount: totals.discount,
          voucherCount: totals.voucherCount,
          voucherDiscount: totals.voucherDiscount,
          total: totals.total,
          notes: dto.notes ?? null,
          receivedAt,
          estimatedDoneAt,
          items: { create: items },
          statusHistory: {
            create: {
              fromStatus: null,
              toStatus: OrderStatus.RECEIVED,
              changedById: currentUser.id,
            },
          },
        },
        include: ORDER_FULL_INCLUDE,
      })
    })

    return toOrderResponse(order, currentUser.role)
  }

  async findAll(
    organizationId: string,
    query: QueryOrdersInput,
  ): Promise<Paginated<OrderSummaryResponse>> {
    const where = this.buildListWhere(organizationId, query)

    const [field, direction] = query.sort.split(':') as [
      'receivedAt' | 'estimatedDoneAt',
      'asc' | 'desc',
    ]

    const [rows, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        orderBy: { [field]: direction },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: ORDER_SUMMARY_INCLUDE,
      }),
      this.prisma.order.count({ where }),
    ])

    return {
      data: rows.map(toOrderSummaryResponse),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    }
  }

  /**
   * Jumlah pesanan per tanggal masuk untuk tampilan kalender.
   * Filter yang sama dengan findAll, sehingga angka di kalender selalu cocok dengan daftarnya.
   * Dikelompokkan di aplikasi (bukan SQL) karena rentang dibatasi 62 hari di skema query.
   */
  async dailyCounts(
    organizationId: string,
    query: QueryOrderDailyCountsInput,
  ): Promise<OrderDailyCountsResponse> {
    const timeZone = this.config.getOrThrow<string>('APP_TIMEZONE')
    const rows = await this.prisma.order.findMany({
      where: this.buildListWhere(organizationId, query),
      select: { receivedAt: true },
    })

    const counts = new Map<string, number>()
    for (const row of rows) {
      const date = zonedDateString(row.receivedAt, timeZone)
      counts.set(date, (counts.get(date) ?? 0) + 1)
    }

    return {
      data: [...counts.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, count]) => ({ date, count })),
    }
  }

  /** Satu-satunya pembentuk filter daftar pesanan — selalu diawali organisasi pemanggil. */
  private buildListWhere(
    organizationId: string,
    query: Pick<QueryOrdersInput, 'status' | 'search' | 'from' | 'to'> & { customerId?: string },
  ): Prisma.OrderWhereInput {
    const timeZone = this.config.getOrThrow<string>('APP_TIMEZONE')
    const where: Prisma.OrderWhereInput = { organizationId }

    if (query.status) {
      const statuses = query.status
        .split(',')
        .map((s) => s.trim())
        .filter((s): s is OrderStatus => s in OrderStatus)
      if (statuses.length > 0) where.status = { in: statuses }
    }

    if (query.customerId) where.customerId = query.customerId

    if (query.from || query.to) {
      const receivedAt: Prisma.DateTimeFilter = {}
      if (query.from) receivedAt.gte = zonedDayRange(query.from, timeZone).start
      if (query.to) receivedAt.lt = zonedDayRange(query.to, timeZone).end
      where.receivedAt = receivedAt
    }

    if (query.search) {
      where.OR = [
        { orderNumber: { contains: query.search, mode: 'insensitive' } },
        { customer: { name: { contains: query.search, mode: 'insensitive' } } },
        { customer: { phone: { contains: query.search.replace(/\D/g, '') } } },
      ]
    }

    return where
  }

  async findOne(id: string, currentUser: AuthUser): Promise<OrderResponse> {
    const order = await this.prisma.order.findFirst({
      where: { id, organizationId: currentUser.organizationId },
      include: ORDER_FULL_INCLUDE,
    })
    if (!order) throw new AppException('RESOURCE_NOT_FOUND')
    const [loyalty, customerCardCode] = await Promise.all([
      this.loyalty.statusFor(currentUser.organizationId, order.customerId),
      this.loyalty.ensureCardCode(currentUser.organizationId, order.customerId),
    ])
    return { ...toOrderResponse(order, currentUser.role), loyalty, customerCardCode }
  }

  /** Ubah Order dan tulis OrderStatusHistory tidak boleh terpisah. */
  async updateStatus(
    id: string,
    dto: UpdateOrderStatusInput,
    currentUser: AuthUser,
  ): Promise<OrderResponse> {
    const order = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.order.findFirst({
        where: { id, organizationId: currentUser.organizationId },
      })
      if (!existing) throw new AppException('RESOURCE_NOT_FOUND')

      const target = dto.status as OrderStatus
      assertTransitionAllowed(existing, target, currentUser.role)

      if (target === OrderStatus.CANCELLED && !dto.note) {
        throw new AppException('VALIDATION_FAILED', {
          fields: { note: 'Alasan pembatalan wajib diisi' },
        })
      }

      if (dto.itemWorkers?.length) {
        await this.applyItemWorkers(tx, existing.id, currentUser, dto.itemWorkers)
      }

      const now = new Date()
      return tx.order.update({
        where: { id },
        data: {
          status: target,
          ...(target === OrderStatus.COMPLETED ? { completedAt: now } : {}),
          ...(target === OrderStatus.CANCELLED
            ? { cancelledAt: now, cancelReason: dto.note ?? null }
            : {}),
          statusHistory: {
            create: {
              fromStatus: existing.status,
              toStatus: target,
              changedById: currentUser.id,
              note: dto.note ?? null,
            },
          },
        },
        include: ORDER_FULL_INCLUDE,
      })
    })

    return toOrderResponse(order, currentUser.role)
  }

  /**
   * `amount` adalah jumlah yang dibayarkan SEKARANG, bukan total kumulatif.
   * paymentStatus diturunkan, tidak pernah diset langsung oleh client.
   */
  async recordPayment(
    id: string,
    dto: RecordPaymentInput,
    currentUser: AuthUser,
  ): Promise<PaymentResponse> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.order.findFirst({
        where: { id, organizationId: currentUser.organizationId },
      })
      if (!existing) throw new AppException('RESOURCE_NOT_FOUND')

      if (existing.status === OrderStatus.CANCELLED) {
        throw new AppException('ORDER_ALREADY_FINAL', { currentStatus: existing.status })
      }

      const paidAmount = existing.paidAmount + dto.amount
      if (paidAmount > existing.total) {
        throw new AppException('PAYMENT_EXCEEDS_TOTAL', {
          total: existing.total,
          paidAmount: existing.paidAmount,
          remainingAmount: existing.total - existing.paidAmount,
        })
      }

      const updated = await tx.order.update({
        where: { id },
        data: {
          paidAmount,
          paymentStatus: derivePaymentStatus(paidAmount, existing.total),
          paymentMethod: dto.method,
          // Riwayat dan jumlah berjalan ditulis dalam transaksi yang sama, jadi tidak bisa selisih.
          payments: {
            create: {
              organizationId: currentUser.organizationId,
              amount: dto.amount,
              method: dto.method,
              receivedById: currentUser.id,
            },
          },
        },
      })

      return {
        id: updated.id,
        total: updated.total,
        paidAmount: updated.paidAmount,
        paymentStatus: updated.paymentStatus,
        paymentMethod: updated.paymentMethod,
      }
    })
  }

  /**
   * Atur biaya karyawan dan siapa yang mengerjakan satu item (OWNER).
   * Boleh juga setelah pesanan selesai — sering baru diisi saat rekap upah.
   */
  async setItemLabor(
    orderId: string,
    itemId: string,
    dto: SetItemLaborInput,
    currentUser: AuthUser,
  ): Promise<OrderResponse> {
    const { organizationId } = currentUser
    const order = await this.prisma.$transaction(async (tx) => {
      const item = await tx.orderItem.findFirst({
        where: { id: itemId, orderId, order: { organizationId } },
        include: { order: { select: { status: true } } },
      })
      if (!item) throw new AppException('RESOURCE_NOT_FOUND')
      if (item.order.status === OrderStatus.CANCELLED) {
        throw new AppException('ORDER_ALREADY_FINAL', { currentStatus: item.order.status })
      }
      await this.assertWorkersInOrganization(tx, organizationId, [dto.workerId])

      await tx.orderItem.update({
        where: { id: itemId },
        data: { laborCost: dto.laborCost, workerId: dto.workerId },
      })
      return tx.order.findUniqueOrThrow({ where: { id: orderId }, include: ORDER_FULL_INCLUDE })
    })
    return toOrderResponse(order, currentUser.role)
  }

  /** Ganti karyawan beberapa item sekaligus (OWNER). Biaya karyawan tidak disentuh. */
  private async applyItemWorkers(
    tx: Prisma.TransactionClient,
    orderId: string,
    currentUser: AuthUser,
    itemWorkers: Array<{ itemId: string; workerId: string | null }>,
  ): Promise<void> {
    if (currentUser.role !== Role.OWNER) {
      throw new AppException('FORBIDDEN_ROLE', { field: 'itemWorkers' })
    }
    const itemIds = [...new Set(itemWorkers.map((w) => w.itemId))]
    const found = await tx.orderItem.count({ where: { id: { in: itemIds }, orderId } })
    if (found !== itemIds.length) throw new AppException('RESOURCE_NOT_FOUND', { itemIds })
    await this.assertWorkersInOrganization(
      tx,
      currentUser.organizationId,
      itemWorkers.map((w) => w.workerId),
    )
    for (const { itemId, workerId } of itemWorkers) {
      await tx.orderItem.update({ where: { id: itemId }, data: { workerId } })
    }
  }

  /**
   * Hadiah kartu stempel: tiap pasang Deep Clean gratis dan tiap voucher memakai 1 hadiah.
   * Total yang diminta tidak boleh melebihi hadiah pelanggan. Baris pelanggan dikunci dulu
   * supaya hadiah yang sama tidak terpakai dua kali oleh pesanan bersamaan.
   */
  private async assertLoyaltyRedemption(
    tx: Prisma.TransactionClient,
    organizationId: string,
    customerId: string,
    dto: CreateOrderInput,
    services: Array<{ id: string; code: string }>,
  ): Promise<void> {
    const { items } = dto
    const requested =
      items.reduce((sum, i) => sum + (i.freeQuantity ?? 0), 0) + (dto.voucherCount ?? 0)
    if (requested === 0) return

    const eligible = new Set(
      services.filter((s) => s.code === LOYALTY_SERVICE_CODE).map((s) => s.id),
    )
    if (items.some((i) => (i.freeQuantity ?? 0) > 0 && !eligible.has(i.serviceId))) {
      throw new AppException('LOYALTY_NOT_ELIGIBLE')
    }

    await this.loyalty.lockCustomer(tx, customerId)
    const status = await this.loyalty.statusFor(organizationId, customerId, tx)
    const available = status.rewardsAvailable
    if (requested > available) {
      throw new AppException('LOYALTY_REWARD_UNAVAILABLE', { requested, available })
    }
  }

  /** Karyawan dari organisasi lain diperlakukan sama dengan yang tidak ada (404). */
  private async assertWorkersInOrganization(
    tx: Prisma.TransactionClient,
    organizationId: string,
    workerIds: Array<string | null | undefined>,
  ): Promise<void> {
    const ids = [...new Set(workerIds.filter((w): w is string => Boolean(w)))]
    if (ids.length === 0) return
    const found = await tx.user.count({ where: { id: { in: ids }, organizationId } })
    if (found !== ids.length) throw new AppException('RESOURCE_NOT_FOUND', { workerIds: ids })
  }

  /**
   * Pakai pelanggan yang sudah ada, atau buat baru dari data inline.
   * Kalau nomor HP inline ternyata sudah terdaftar, pakai yang ada dan jangan error —
   * ini alur yang paling sering terjadi di meja outlet.
   */
  private async resolveCustomer(
    tx: Prisma.TransactionClient,
    organizationId: string,
    dto: CreateOrderInput,
  ): Promise<string> {
    if (dto.customerId) {
      const customer = await tx.customer.findFirst({
        where: { id: dto.customerId, organizationId },
      })
      if (!customer) throw new AppException('RESOURCE_NOT_FOUND', { customerId: dto.customerId })
      return customer.id
    }

    const inline = dto.customer!
    const phone = normalizePhone(inline.phone)
    const existing = await tx.customer.findUnique({
      where: { organizationId_phone: { organizationId, phone } },
    })
    if (existing) return existing.id

    const created = await tx.customer.create({
      data: { organizationId, name: inline.name, phone, notes: inline.notes ?? null },
    })
    return created.id
  }
}

export { isFinalStatus }
