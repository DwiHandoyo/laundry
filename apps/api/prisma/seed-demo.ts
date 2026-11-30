/**
 * Data demo untuk mencoba aplikasi: pelanggan, pesanan di semua status, dan satu akun staff.
 * Hanya untuk development — ditolak kalau NODE_ENV=production.
 *
 * Harga, total, estimasi selesai, status bayar, dan nomor pesanan memakai fungsi yang
 * sama dengan OrdersService, sehingga data demo tidak bisa "melenceng" dari aturan API.
 */
import {
  OrderStatus,
  PaymentMethod,
  PrismaClient,
  Role,
  type Service,
} from '@prisma/client'
import type { ConfigService } from '@nestjs/config'
import * as argon2 from 'argon2'
import { normalizePhone } from '../src/common/utils/phone'
import { OrderNumberService } from '../src/modules/orders/order-number.service'
import {
  buildOrderItems,
  calculateEstimatedDoneAt,
  calculateOrderTotals,
  derivePaymentStatus,
} from '../src/modules/orders/order-pricing'

const prisma = new PrismaClient()
const timeZone = process.env.APP_TIMEZONE ?? 'Asia/Jakarta'
const orderNumbers = new OrderNumberService({ getOrThrow: () => timeZone } as unknown as ConfigService)

const STAFF = { name: 'Sari Staff', email: 'staff@laundry.id', password: 'staff12345' }
const DEMO_LABOR_COST = 12_500

const CUSTOMERS = [
  { name: 'Andi Wijaya', phone: '0812-3456-7890', notes: 'Sepatu putih, jangan disikat keras' },
  { name: 'Rina Kartika', phone: '081298765432', notes: null },
  { name: 'Budi Hartono', phone: '0813 1122 3344', notes: 'Pelanggan langganan' },
  { name: 'Dewi Lestari', phone: '085711223344', notes: null },
  { name: 'Fajar Nugroho', phone: '087788990011', notes: 'Minta dikabari lewat WhatsApp' },
  { name: 'Siti Rahma', phone: '081355667788', notes: null },
  { name: 'Yoga Pratama', phone: '082144556677', notes: null },
  { name: 'Maya Anggraini', phone: '089612345678', notes: 'Sepatu suede' },
]

type Step = { to: OrderStatus; hoursAfter: number; note?: string }

type DemoOrder = {
  customer: number
  /** Berapa jam yang lalu pesanan diterima. */
  receivedHoursAgo: number
  items: Array<{ code: string; quantity: number; notes?: string }>
  discount?: number
  notes?: string
  /** Transisi status setelah RECEIVED, dengan jarak jam dari receivedAt. */
  steps?: Step[]
  /** Pembayaran: nominal dan jam setelah receivedAt. `'full'` = lunas. */
  payment?: { amount: number | 'full'; method: PaymentMethod; hoursAfter: number }
  byStaff?: boolean
}

const ORDERS: DemoOrder[] = [
  // --- Hari ini: baru masuk
  { customer: 0, receivedHoursAgo: 1, items: [{ code: 'SHOE_WASH_REGULAR', quantity: 2, notes: 'Nike AF1 putih' }] },
  {
    customer: 1,
    receivedHoursAgo: 2,
    items: [{ code: 'SHOE_WASH_EXPRESS', quantity: 1 }],
    payment: { amount: 'full', method: PaymentMethod.CASH, hoursAfter: 0 },
    byStaff: true,
  },
  {
    customer: 2,
    receivedHoursAgo: 3,
    items: [
      { code: 'REPAINT_FULL', quantity: 1, notes: 'Warna hitam doff' },
      { code: 'SHOE_WASH_DEEP', quantity: 1 },
    ],
    discount: 25_000,
    payment: { amount: 100_000, method: PaymentMethod.TRANSFER, hoursAfter: 0 },
    notes: 'DP dulu, sisanya saat ambil',
  },

  // --- Sedang dikerjakan
  {
    customer: 3,
    receivedHoursAgo: 26,
    items: [{ code: 'SHOE_WASH_DEEP', quantity: 2 }],
    steps: [{ to: OrderStatus.IN_PROGRESS, hoursAfter: 3 }],
    byStaff: true,
  },
  {
    customer: 4,
    receivedHoursAgo: 50,
    items: [{ code: 'REPAINT_PARTIAL', quantity: 1, notes: 'Bagian toe box' }, { code: 'REGLUE_SOLE', quantity: 1 }],
    steps: [{ to: OrderStatus.IN_PROGRESS, hoursAfter: 5 }],
    payment: { amount: 50_000, method: PaymentMethod.CASH, hoursAfter: 0 },
  },
  // Terlambat: estimasi 3 hari, sudah 5 hari masih dikerjakan
  {
    customer: 5,
    receivedHoursAgo: 120,
    items: [{ code: 'REGLUE_SOLE', quantity: 2 }],
    steps: [{ to: OrderStatus.IN_PROGRESS, hoursAfter: 20 }],
  },

  // --- Siap diambil
  {
    customer: 6,
    receivedHoursAgo: 75,
    items: [{ code: 'SHOE_WASH_REGULAR', quantity: 3 }],
    steps: [
      { to: OrderStatus.IN_PROGRESS, hoursAfter: 4 },
      { to: OrderStatus.READY, hoursAfter: 52 },
    ],
    payment: { amount: 'full', method: PaymentMethod.TRANSFER, hoursAfter: 0 },
  },
  {
    customer: 7,
    receivedHoursAgo: 30,
    items: [{ code: 'SHOE_WASH_EXPRESS', quantity: 1, notes: 'Suede, hati-hati' }],
    steps: [
      { to: OrderStatus.IN_PROGRESS, hoursAfter: 1 },
      { to: OrderStatus.READY, hoursAfter: 20 },
    ],
    byStaff: true,
  },
  // Siap diambil tapi sudah lewat estimasi dan belum dibayar
  {
    customer: 0,
    receivedHoursAgo: 170,
    items: [{ code: 'SHOE_WASH_DEEP', quantity: 1 }],
    steps: [
      { to: OrderStatus.IN_PROGRESS, hoursAfter: 6 },
      { to: OrderStatus.READY, hoursAfter: 90 },
    ],
  },

  // --- Selesai (salah satunya hari ini, supaya muncul di ringkasan harian)
  {
    customer: 2,
    receivedHoursAgo: 80,
    items: [{ code: 'SHOE_WASH_REGULAR', quantity: 2 }],
    steps: [
      { to: OrderStatus.IN_PROGRESS, hoursAfter: 2 },
      { to: OrderStatus.READY, hoursAfter: 50 },
      { to: OrderStatus.COMPLETED, hoursAfter: 79 },
    ],
    payment: { amount: 'full', method: PaymentMethod.CASH, hoursAfter: 79 },
  },
  {
    customer: 1,
    receivedHoursAgo: 240,
    items: [{ code: 'REPAINT_FULL', quantity: 1 }],
    steps: [
      { to: OrderStatus.IN_PROGRESS, hoursAfter: 5 },
      { to: OrderStatus.READY, hoursAfter: 150 },
      { to: OrderStatus.COMPLETED, hoursAfter: 170 },
    ],
    payment: { amount: 'full', method: PaymentMethod.TRANSFER, hoursAfter: 170 },
  },
  {
    customer: 3,
    receivedHoursAgo: 200,
    items: [{ code: 'SHOE_WASH_EXPRESS', quantity: 2 }, { code: 'REGLUE_SOLE', quantity: 1 }],
    steps: [
      { to: OrderStatus.IN_PROGRESS, hoursAfter: 1 },
      { to: OrderStatus.READY, hoursAfter: 24 },
      { to: OrderStatus.COMPLETED, hoursAfter: 60 },
    ],
    payment: { amount: 'full', method: PaymentMethod.CASH, hoursAfter: 60 },
    byStaff: true,
  },

  // --- Dibatalkan
  {
    customer: 4,
    receivedHoursAgo: 96,
    items: [{ code: 'REPAINT_PARTIAL', quantity: 1 }],
    steps: [{ to: OrderStatus.CANCELLED, hoursAfter: 2, note: 'Pelanggan batal, sepatu diambil kembali' }],
  },
]

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000)
const addHours = (date: Date, hours: number) => new Date(date.getTime() + hours * 3_600_000)

async function ensureStaff(organizationId: string) {
  const existing = await prisma.user.findUnique({ where: { email: STAFF.email } })
  if (existing) return existing
  return prisma.user.create({
    data: {
      organizationId,
      name: STAFF.name,
      email: STAFF.email,
      passwordHash: await argon2.hash(STAFF.password, { type: argon2.argon2id }),
      role: Role.STAFF,
    },
  })
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('seed-demo tidak boleh dijalankan di production.')
  }

  const owner = await prisma.user.findFirst({ where: { role: Role.OWNER }, orderBy: { createdAt: 'asc' } })
  if (!owner) throw new Error('Akun owner belum ada. Jalankan `npm run api:seed` lebih dulu.')

  // Semua data demo masuk ke organisasi milik owner tersebut.
  const { organizationId } = owner

  const services = await prisma.service.findMany({ where: { organizationId } })
  const byCode = new Map<string, Service>(services.map((s) => [s.code, s]))
  if (byCode.size === 0) throw new Error('Layanan belum ada. Jalankan `npm run api:seed` lebih dulu.')

  const staff = await ensureStaff(organizationId)
  console.log(`Akun staff: ${STAFF.email} / ${STAFF.password}`)

  const customers = []
  for (const c of CUSTOMERS) {
    const phone = normalizePhone(c.phone)
    customers.push(
      await prisma.customer.upsert({
        where: { organizationId_phone: { organizationId, phone } },
        update: {},
        create: { organizationId, name: c.name, phone, notes: c.notes },
      }),
    )
  }
  console.log(`Pelanggan: ${customers.length} baris siap.`)

  const demoCustomerIds = customers.map((c) => c.id)
  const existingOrders = await prisma.order.count({ where: { customerId: { in: demoCustomerIds } } })
  if (existingOrders > 0) {
    console.log(`Pesanan demo sudah ada (${existingOrders}) — dilewati supaya tidak dobel.`)
    return
  }

  // Urutkan dari yang paling lama supaya nomor pesanan per hari tetap berurutan.
  const ordered = [...ORDERS].sort((a, b) => b.receivedHoursAgo - a.receivedHoursAgo)

  for (const demo of ordered) {
    const customer = customers[demo.customer]
    const creator = demo.byStaff ? staff : owner
    const picked = demo.items.map((item) => {
      const service = byCode.get(item.code)
      if (!service) throw new Error(`Layanan ${item.code} tidak ditemukan.`)
      return service
    })

    const priced = buildOrderItems(
      demo.items.map((item, index) => ({ serviceId: picked[index].id, quantity: item.quantity, notes: item.notes })),
      picked,
    )
    const totals = calculateOrderTotals(priced, demo.discount ?? 0)
    const receivedAt = hoursAgo(demo.receivedHoursAgo)
    const estimatedDoneAt = calculateEstimatedDoneAt(picked, receivedAt)

    // Riwayat status: RECEIVED lalu langkah-langkah berikutnya.
    const history: Array<{ fromStatus: OrderStatus | null; toStatus: OrderStatus; note: string | null; createdAt: Date }> = [
      { fromStatus: null, toStatus: OrderStatus.RECEIVED, note: null, createdAt: receivedAt },
    ]
    for (const step of demo.steps ?? []) {
      history.push({
        fromStatus: history[history.length - 1].toStatus,
        toStatus: step.to,
        note: step.note ?? null,
        createdAt: addHours(receivedAt, step.hoursAfter),
      })
    }
    const last = history[history.length - 1]

    const paidAmount = demo.payment ? (demo.payment.amount === 'full' ? totals.total : demo.payment.amount) : 0
    const paidAt = demo.payment ? addHours(receivedAt, demo.payment.hoursAfter) : null
    const updatedAt = new Date(Math.max(last.createdAt.getTime(), paidAt?.getTime() ?? 0))
    // Pesanan selesai diberi contoh biaya karyawan supaya laporan laba bersih punya isi.
    const isDone = last.toStatus === OrderStatus.COMPLETED

    await prisma.$transaction(async (tx) => {
      const orderNumber = await orderNumbers.next(tx, organizationId, receivedAt)
      await tx.order.create({
        data: {
          organizationId,
          orderNumber,
          customerId: customer.id,
          createdById: creator.id,
          status: last.toStatus,
          subtotal: totals.subtotal,
          discount: totals.discount,
          total: totals.total,
          paidAmount,
          paymentStatus: derivePaymentStatus(paidAmount, totals.total),
          paymentMethod: demo.payment?.method ?? null,
          notes: demo.notes ?? null,
          receivedAt,
          estimatedDoneAt,
          completedAt: last.toStatus === OrderStatus.COMPLETED ? last.createdAt : null,
          cancelledAt: last.toStatus === OrderStatus.CANCELLED ? last.createdAt : null,
          cancelReason: last.toStatus === OrderStatus.CANCELLED ? last.note : null,
          createdAt: receivedAt,
          updatedAt,
          items: {
            create: priced.map((item) => ({
              ...item,
              createdAt: receivedAt,
              ...(isDone ? { laborCost: DEMO_LABOR_COST, workerId: staff.id } : {}),
            })),
          },
          statusHistory: {
            create: history.map((h) => ({ ...h, changedById: creator.id })),
          },
          // Riwayat pembayaran wajib ada, karena laporan uang masuk membacanya (paidAmount = Σ payments).
          ...(demo.payment && paidAt && paidAmount > 0
            ? {
                payments: {
                  create: {
                    organizationId,
                    amount: paidAmount,
                    method: demo.payment.method,
                    receivedById: creator.id,
                    paidAt,
                  },
                },
              }
            : {}),
        },
      })
    })
  }

  console.log(`Pesanan demo: ${ORDERS.length} baris dibuat.`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
