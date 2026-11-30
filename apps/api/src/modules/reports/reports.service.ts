import { Injectable } from '@nestjs/common'
import {
  OrderStatus,
  PAYMENT_METHOD_VALUES,
  type DailySummaryResponse,
  type ExpenseCategory,
  type PaymentMethod,
  type ProfitReportResponse,
  type ProfitTotals,
} from '@laundry/shared'
import { ConfigService } from '@nestjs/config'
import { zonedDateString, zonedDayRange } from '../../common/utils/date'
import { PrismaService } from '../../prisma/prisma.service'
import { granularityFor, marginPercent, periodBuckets, previousPeriod } from './profit-periods'

type Granularity = 'day' | 'month'

interface ProfitRows {
  income: Array<{ period: string; method: PaymentMethod; amount: bigint }>
  expense: Array<{ period: string; category: ExpenseCategory; amount: bigint }>
  labor: Array<{
    period: string
    workerId: string | null
    workerName: string | null
    pairs: bigint
    amount: bigint
    missing: bigint
  }>
}

const sumAmounts = (rows: Array<{ amount: bigint }>) => rows.reduce((sum, r) => sum + Number(r.amount), 0)

function totalsOf(rows: ProfitRows): ProfitTotals {
  const income = sumAmounts(rows.income)
  const expense = sumAmounts(rows.expense)
  const labor = sumAmounts(rows.labor)
  return { income, expense, labor, net: income - expense - labor }
}

function addTo(map: Map<string, number>, key: string, value: number) {
  map.set(key, (map.get(key) ?? 0) + value)
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Semua angka dibatasi ke satu organisasi. Query SQL mentah di bawah TIDAK melewati
   * filter otomatis apa pun — setiap WHERE wajib memuat "organizationId".
   */
  async dailySummary(organizationId: string, date?: string): Promise<DailySummaryResponse> {
    const timeZone = this.config.getOrThrow<string>('APP_TIMEZONE')
    const targetDate = date ?? zonedDateString(new Date(), timeZone)
    const { start, end } = zonedDayRange(targetDate, timeZone)

    const [statusGroups, newOrders, completedOrders, billed, collected, outstanding, topServices] =
      await Promise.all([
        // Foto kondisi SAAT INI — berapa yang menumpuk di rak, tanpa memandang tanggal masuk.
        this.prisma.order.groupBy({
          by: ['status'],
          where: { organizationId },
          _count: { _all: true },
        }),

        this.prisma.order.count({
          where: { organizationId, receivedAt: { gte: start, lt: end } },
        }),

        this.prisma.order.count({
          where: { organizationId, completedAt: { gte: start, lt: end } },
        }),

        // SUM di-cast ke BIGINT supaya total tidak meluap batas Int PostgreSQL.
        this.prisma.$queryRaw<Array<{ sum: bigint | null }>>`
          SELECT COALESCE(SUM("total"), 0)::BIGINT AS sum
          FROM "orders"
          WHERE "organizationId" = ${organizationId}::uuid
            AND "receivedAt" >= ${start} AND "receivedAt" < ${end}
            AND "status" <> 'CANCELLED'
        `,

        // Uang yang benar-benar diterima hari itu, dari riwayat pembayaran.
        this.prisma.$queryRaw<Array<{ sum: bigint | null }>>`
          SELECT COALESCE(SUM(p."amount"), 0)::BIGINT AS sum
          FROM "payments" p
          JOIN "orders" o ON o."id" = p."orderId"
          WHERE p."organizationId" = ${organizationId}::uuid
            AND p."paidAt" >= ${start} AND p."paidAt" < ${end}
            AND o."status" <> 'CANCELLED'
        `,

        // Lintas tanggal: semua pesanan aktif yang belum lunas.
        this.prisma.$queryRaw<Array<{ sum: bigint | null }>>`
          SELECT COALESCE(SUM("total" - "paidAmount"), 0)::BIGINT AS sum
          FROM "orders"
          WHERE "organizationId" = ${organizationId}::uuid
            AND "status" <> 'CANCELLED' AND "paymentStatus" <> 'PAID'
        `,

        this.prisma.$queryRaw<
          Array<{ serviceId: string; serviceName: string; quantity: bigint; revenue: bigint }>
        >`
          SELECT oi."serviceId"       AS "serviceId",
                 oi."serviceName"     AS "serviceName",
                 SUM(oi."quantity")::BIGINT AS quantity,
                 SUM(oi."subtotal")::BIGINT AS revenue
          FROM "order_items" oi
          JOIN "orders" o ON o."id" = oi."orderId"
          WHERE o."organizationId" = ${organizationId}::uuid
            AND o."receivedAt" >= ${start} AND o."receivedAt" < ${end}
            AND o."status" <> 'CANCELLED'
          GROUP BY oi."serviceId", oi."serviceName"
          ORDER BY quantity DESC
          LIMIT 5
        `,
      ])

    const ordersByStatus = Object.fromEntries(
      Object.values(OrderStatus).map((s) => [s, 0]),
    ) as Record<OrderStatus, number>
    for (const group of statusGroups) {
      ordersByStatus[group.status] = group._count._all
    }

    return {
      date: targetDate,
      ordersByStatus,
      newOrders,
      completedOrders,
      revenue: {
        billed: Number(billed[0]?.sum ?? 0),
        collected: Number(collected[0]?.sum ?? 0),
        outstanding: Number(outstanding[0]?.sum ?? 0),
      },
      topServices: topServices.map((t) => ({
        serviceId: t.serviceId,
        serviceName: t.serviceName,
        quantity: Number(t.quantity),
        revenue: Number(t.revenue),
      })),
    }
  }

  /**
   * Laba bersih berbasis kas: uang masuk (riwayat pembayaran) dikurangi pengeluaran,
   * keduanya menurut tanggal kalender WIB. Pembayaran untuk pesanan yang kemudian
   * dibatalkan tidak dihitung, sama seperti rekap harian.
   */
  async profit(organizationId: string, from: string, to: string): Promise<ProfitReportResponse> {
    const granularity = granularityFor(from, to)
    const previous = previousPeriod(from, to)

    const [current, prior] = await Promise.all([
      this.profitRows(organizationId, from, to, granularity),
      this.profitRows(organizationId, previous.from, previous.to, granularity),
    ])

    const totals = totalsOf(current)

    const incomeByMethod = Object.fromEntries(PAYMENT_METHOD_VALUES.map((m) => [m, 0])) as Record<
      PaymentMethod,
      number
    >
    for (const row of current.income) incomeByMethod[row.method] += Number(row.amount)

    const byCategory = new Map<ExpenseCategory, number>()
    for (const row of current.expense) {
      byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + Number(row.amount))
    }

    const incomeByPeriod = new Map<string, number>()
    for (const row of current.income) addTo(incomeByPeriod, row.period, Number(row.amount))
    const expenseByPeriod = new Map<string, number>()
    for (const row of current.expense) addTo(expenseByPeriod, row.period, Number(row.amount))
    const laborByPeriod = new Map<string, number>()
    for (const row of current.labor) addTo(laborByPeriod, row.period, Number(row.amount))

    // Rekap per karyawan lintas periode. Baris tanpa biaya (missing) hanya dihitung sebagai peringatan.
    const workers = new Map<string, { worker: { id: string; name: string } | null; pairs: number; amount: number }>()
    let laborMissingItems = 0
    for (const row of current.labor) {
      laborMissingItems += Number(row.missing)
      if (Number(row.pairs) === 0) continue
      const key = row.workerId ?? '-'
      const entry = workers.get(key) ?? {
        worker: row.workerId ? { id: row.workerId, name: row.workerName ?? '' } : null,
        pairs: 0,
        amount: 0,
      }
      entry.pairs += Number(row.pairs)
      entry.amount += Number(row.amount)
      workers.set(key, entry)
    }

    return {
      from,
      to,
      ...totals,
      marginPercent: marginPercent(totals.net, totals.income),
      incomeByMethod,
      expenseByCategory: [...byCategory.entries()]
        .map(([category, amount]) => ({ category, amount }))
        .sort((a, b) => b.amount - a.amount),
      laborByWorker: [...workers.values()].sort((a, b) => b.amount - a.amount),
      laborMissingItems,
      granularity,
      series: periodBuckets(from, to, granularity).map((period) => ({
        period,
        income: incomeByPeriod.get(period) ?? 0,
        expense: expenseByPeriod.get(period) ?? 0,
        labor: laborByPeriod.get(period) ?? 0,
      })),
      previous: { ...previous, ...totalsOf(prior) },
    }
  }

  /** Setiap WHERE wajib memuat organizationId — query mentah tidak punya filter otomatis. */
  private async profitRows(
    organizationId: string,
    from: string,
    to: string,
    granularity: Granularity,
  ): Promise<ProfitRows> {
    const timeZone = this.config.getOrThrow<string>('APP_TIMEZONE')
    const start = zonedDayRange(from, timeZone).start
    const end = zonedDayRange(to, timeZone).end
    const pattern = granularity === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM'

    const [income, expense, labor] = await Promise.all([
      // paidAt disimpan sebagai timestamp UTC tanpa zona; ubah ke jam dinding WIB sebelum
      // diambil tanggalnya, supaya pembayaran jam 23.30 WIB tidak jatuh ke hari berikutnya.
      this.prisma.$queryRaw<ProfitRows['income']>`
        SELECT to_char((p."paidAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}, ${pattern}) AS period,
               p."method"                     AS method,
               SUM(p."amount")::BIGINT        AS amount
        FROM "payments" p
        JOIN "orders" o ON o."id" = p."orderId"
        WHERE p."organizationId" = ${organizationId}::uuid
          AND p."paidAt" >= ${start} AND p."paidAt" < ${end}
          AND o."status" <> 'CANCELLED'
        GROUP BY 1, 2
      `,
      this.prisma.$queryRaw<ProfitRows['expense']>`
        SELECT to_char(e."spentOn", ${pattern}) AS period,
               e."category"                   AS category,
               SUM(e."amount")::BIGINT        AS amount
        FROM "expenses" e
        WHERE e."organizationId" = ${organizationId}::uuid
          AND e."spentOn" >= ${from}::date AND e."spentOn" <= ${to}::date
        GROUP BY 1, 2
      `,
      // Biaya karyawan = laborCost × quantity, diakui pada tanggal pesanan SELESAI (WIB).
      // Pesanan batal tidak pernah COMPLETED, jadi otomatis tidak terhitung.
      this.prisma.$queryRaw<ProfitRows['labor']>`
        SELECT to_char((o."completedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}, ${pattern}) AS period,
               oi."workerId"                                                     AS "workerId",
               u."name"                                                          AS "workerName",
               COALESCE(SUM(oi."quantity") FILTER (WHERE oi."laborCost" IS NOT NULL), 0)::BIGINT AS pairs,
               COALESCE(SUM(oi."laborCost"::BIGINT * oi."quantity"), 0)::BIGINT AS amount,
               COUNT(*) FILTER (WHERE oi."laborCost" IS NULL)::BIGINT            AS missing
        FROM "order_items" oi
        JOIN "orders" o ON o."id" = oi."orderId"
        LEFT JOIN "users" u ON u."id" = oi."workerId"
        WHERE o."organizationId" = ${organizationId}::uuid
          AND o."status" = 'COMPLETED'
          AND o."completedAt" >= ${start} AND o."completedAt" < ${end}
        GROUP BY 1, 2, 3
      `,
    ])

    return { income, expense, labor }
  }
}
