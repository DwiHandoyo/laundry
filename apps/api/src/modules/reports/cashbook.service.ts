import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { OrderStatus, type CashbookEntry, type CashbookResponse } from '@laundry/shared'
import { zonedDateString, zonedDayRange } from '../../common/utils/date'
import { PrismaService } from '../../prisma/prisma.service'
import { buildCashbookWorkbook } from './cashbook-excel'
import { ReportsService } from './reports.service'

/**
 * Buku kas: setiap uang masuk dan keluar sebagai baris terpisah.
 * Aturannya SAMA dengan laporan laba (ReportsService.profit), sehingga total di sini
 * selalu cocok dengan angka laba bersih untuk periode yang sama:
 * - masuk  = pembayaran (paidAt), di luar pesanan batal
 * - keluar = pengeluaran (spentOn) + upah karyawan item pesanan SELESAI (completedAt)
 */
@Injectable()
export class CashbookService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly reports: ReportsService,
  ) {}

  /** File .xlsx: sheet "Buku Kas" (semua transaksi) + "Ringkasan" (angka laporan laba). */
  async workbook(organizationId: string, from: string, to: string): Promise<Buffer> {
    const [organization, cashbook, profit] = await Promise.all([
      this.prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { name: true } }),
      this.cashbook(organizationId, from, to),
      this.reports.profit(organizationId, from, to),
    ])
    return buildCashbookWorkbook(organization.name, cashbook, profit)
  }

  async cashbook(organizationId: string, from: string, to: string): Promise<CashbookResponse> {
    const timeZone = this.config.getOrThrow<string>('APP_TIMEZONE')
    const start = zonedDayRange(from, timeZone).start
    const end = zonedDayRange(to, timeZone).end

    const [payments, expenses, laborItems] = await Promise.all([
      this.prisma.payment.findMany({
        where: {
          organizationId,
          paidAt: { gte: start, lt: end },
          order: { status: { not: OrderStatus.CANCELLED } },
        },
        include: {
          order: { select: { id: true, orderNumber: true, customer: { select: { name: true } } } },
          receivedBy: { select: { name: true } },
        },
      }),
      this.prisma.expense.findMany({
        where: {
          organizationId,
          spentOn: { gte: new Date(`${from}T00:00:00.000Z`), lte: new Date(`${to}T00:00:00.000Z`) },
        },
        include: { createdBy: { select: { name: true } } },
      }),
      this.prisma.orderItem.findMany({
        where: {
          laborCost: { not: null },
          order: { organizationId, status: OrderStatus.COMPLETED, completedAt: { gte: start, lt: end } },
        },
        include: {
          order: { select: { id: true, orderNumber: true, completedAt: true } },
          worker: { select: { name: true } },
        },
      }),
    ])

    // Kunci urut sekunder: waktu kejadian, supaya baris di hari yang sama berurutan wajar.
    const rows: Array<CashbookEntry & { sortKey: string }> = [
      ...payments.map((p) => ({
        id: p.id,
        date: zonedDateString(p.paidAt, timeZone),
        direction: 'IN' as const,
        source: 'PAYMENT' as const,
        category: null,
        method: p.method,
        description: `Pembayaran ${p.order.customer.name}`,
        order: { id: p.order.id, orderNumber: p.order.orderNumber },
        person: p.receivedBy.name,
        amount: p.amount,
        sortKey: p.paidAt.toISOString(),
      })),
      ...expenses.map((e) => ({
        id: e.id,
        date: e.spentOn.toISOString().slice(0, 10),
        direction: 'OUT' as const,
        source: 'EXPENSE' as const,
        category: e.category,
        method: null,
        description: e.description ?? '',
        order: null,
        person: e.createdBy.name,
        amount: e.amount,
        sortKey: e.createdAt.toISOString(),
      })),
      ...laborItems.map((item) => ({
        id: item.id,
        date: zonedDateString(item.order.completedAt!, timeZone),
        direction: 'OUT' as const,
        source: 'LABOR' as const,
        category: null,
        method: null,
        description: `${item.serviceName} × ${item.quantity} @ ${item.laborCost}`,
        order: { id: item.order.id, orderNumber: item.order.orderNumber },
        person: item.worker?.name ?? null,
        amount: item.laborCost! * item.quantity,
        sortKey: item.order.completedAt!.toISOString(),
      })),
    ]
    rows.sort((a, b) => a.date.localeCompare(b.date) || a.sortKey.localeCompare(b.sortKey))

    const totalIn = rows.filter((r) => r.direction === 'IN').reduce((sum, r) => sum + r.amount, 0)
    const totalOut = rows.filter((r) => r.direction === 'OUT').reduce((sum, r) => sum + r.amount, 0)

    return {
      from,
      to,
      totalIn,
      totalOut,
      net: totalIn - totalOut,
      entries: rows.map(({ sortKey: _sortKey, ...entry }) => entry),
    }
  }
}
