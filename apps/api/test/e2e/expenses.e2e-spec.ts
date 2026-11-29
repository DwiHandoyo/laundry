import { INestApplication } from '@nestjs/common'
import request from 'supertest'
import { PrismaService } from '../../src/prisma/prisma.service'
import { API, bootstrapTestApp, seedSecondOrganization, seedUsersAndServices } from './helpers'

/** Tanggal hari ini menurut WIB, sama seperti yang dipakai server. */
const todayWib = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(),
  )

describe('Expenses & profit report (e2e)', () => {
  let app: INestApplication
  let prisma: PrismaService
  let ownerToken: string
  let staffToken: string
  let ownerBToken: string
  let washId: string

  const server = () => app.getHttpServer()
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` })
  const login = async (email: string): Promise<string> => {
    const res = await request(server()).post(`${API}/auth/login`).send({ email, password: 'rahasia123' }).expect(200)
    return res.body.accessToken
  }

  const addExpense = (token: string, body: Record<string, unknown>) =>
    request(server()).post(`${API}/expenses`).set(auth(token)).send(body)

  beforeAll(async () => {
    app = await bootstrapTestApp()
  })

  afterAll(async () => {
    await app.close()
  })

  beforeEach(async () => {
    const seeded = await seedUsersAndServices(app)
    prisma = seeded.prisma
    washId = seeded.wash.id
    await seedSecondOrganization(app)
    ownerToken = await login('owner@test.id')
    staffToken = await login('staff@test.id')
    ownerBToken = await login('owner-b@test.id')
  })

  it('staff bisa mencatat, tapi hanya melihat catatannya sendiri dan tidak bisa mengubah/menghapus', async () => {
    const today = todayWib()
    const mine = await addExpense(staffToken, { category: 'SUPPLIES', amount: 45_000, spentOn: today, description: 'Sabun' }).expect(201)
    expect(mine.body).toMatchObject({ category: 'SUPPLIES', amount: 45_000, spentOn: today, description: 'Sabun' })
    expect(mine.body.createdBy.name).toBe('Budi Santoso')

    await addExpense(ownerToken, { category: 'RENT', amount: 1_500_000, spentOn: today }).expect(201)

    const staffList = await request(server()).get(`${API}/expenses`).set(auth(staffToken)).expect(200)
    expect(staffList.body.data).toHaveLength(1)
    expect(staffList.body.totalAmount).toBe(45_000)

    const ownerList = await request(server()).get(`${API}/expenses`).set(auth(ownerToken)).expect(200)
    expect(ownerList.body.data).toHaveLength(2)
    expect(ownerList.body.totalAmount).toBe(1_545_000)

    await request(server()).patch(`${API}/expenses/${mine.body.id}`).set(auth(staffToken)).send({ amount: 1 }).expect(403)
    await request(server()).delete(`${API}/expenses/${mine.body.id}`).set(auth(staffToken)).expect(403)

    const updated = await request(server())
      .patch(`${API}/expenses/${mine.body.id}`)
      .set(auth(ownerToken))
      .send({ amount: 50_000, description: null })
      .expect(200)
    expect(updated.body).toMatchObject({ amount: 50_000, description: null })

    await request(server()).delete(`${API}/expenses/${mine.body.id}`).set(auth(ownerToken)).expect(204)
    expect(await prisma.expense.count()).toBe(1)
  })

  it('menolak nominal tidak valid dan tanggal di masa depan', async () => {
    const zero = await addExpense(ownerToken, { category: 'OTHER', amount: 0, spentOn: todayWib() }).expect(400)
    expect(zero.body.code).toBe('VALIDATION_FAILED')
    await addExpense(ownerToken, { category: 'OTHER', amount: 1000, spentOn: '2026-02-30' }).expect(400)
    await addExpense(ownerToken, { category: 'OTHER', amount: 1000, spentOn: '2999-01-01' }).expect(400)
  })

  it('pengeluaran organisasi lain tidak terlihat dan tidak bisa diubah (404)', async () => {
    const expense = await addExpense(ownerToken, { category: 'SALARY', amount: 2_000_000, spentOn: todayWib() }).expect(201)

    const list = await request(server()).get(`${API}/expenses`).set(auth(ownerBToken)).expect(200)
    expect(list.body.data).toHaveLength(0)

    const patch = await request(server()).patch(`${API}/expenses/${expense.body.id}`).set(auth(ownerBToken)).send({ amount: 1 })
    expect(patch.status).toBe(404)
    await request(server()).delete(`${API}/expenses/${expense.body.id}`).set(auth(ownerBToken)).expect(404)
  })

  it('laba bersih = pembayaran diterima − pengeluaran, pesanan batal tidak dihitung', async () => {
    const today = todayWib()
    const order = (await request(server())
      .post(`${API}/orders`)
      .set(auth(staffToken))
      .send({ customer: { name: 'Andi', phone: '081234567890' }, items: [{ serviceId: washId, quantity: 4 }] })
      .expect(201)).body // total 140.000

    const pay = (amount: number, method: 'CASH' | 'TRANSFER') =>
      request(server()).patch(`${API}/orders/${order.id}/payment`).set(auth(staffToken)).send({ amount, method }).expect(200)
    await pay(40_000, 'CASH')
    await pay(100_000, 'TRANSFER')

    // Pesanan kedua dibayar lalu dibatalkan — uangnya tidak masuk laba.
    const cancelled = (await request(server())
      .post(`${API}/orders`)
      .set(auth(staffToken))
      .send({ customer: { name: 'Budi', phone: '081299998888' }, items: [{ serviceId: washId, quantity: 1 }] })
      .expect(201)).body
    await request(server()).patch(`${API}/orders/${cancelled.id}/payment`).set(auth(staffToken)).send({ amount: 35_000, method: 'CASH' }).expect(200)
    await request(server()).patch(`${API}/orders/${cancelled.id}/status`).set(auth(ownerToken)).send({ status: 'CANCELLED', note: 'Batal' }).expect(200)

    // Riwayat pembayaran selalu sama dengan paidAmount.
    const payments = await prisma.payment.findMany({ where: { orderId: order.id } })
    expect(payments.map((p) => p.amount).sort()).toEqual([100_000, 40_000].sort())

    await addExpense(ownerToken, { category: 'SUPPLIES', amount: 30_000, spentOn: today }).expect(201)
    await addExpense(staffToken, { category: 'TRANSPORT', amount: 10_000, spentOn: today }).expect(201)

    await request(server()).get(`${API}/reports/profit?from=${today}&to=${today}`).set(auth(staffToken)).expect(403)

    const report = await request(server()).get(`${API}/reports/profit?from=${today}&to=${today}`).set(auth(ownerToken)).expect(200)
    expect(report.body).toMatchObject({
      income: 140_000,
      expense: 40_000,
      net: 100_000,
      marginPercent: 71.4,
      incomeByMethod: { CASH: 40_000, TRANSFER: 100_000 },
      expenseByCategory: [
        { category: 'SUPPLIES', amount: 30_000 },
        { category: 'TRANSPORT', amount: 10_000 },
      ],
      granularity: 'day',
      series: [{ period: today, income: 140_000, expense: 40_000 }],
      previous: { income: 0, expense: 0, net: 0 },
    })

    // Rekap harian kini memakai riwayat pembayaran yang sama.
    const summary = await request(server()).get(`${API}/reports/daily-summary?date=${today}`).set(auth(ownerToken)).expect(200)
    expect(summary.body.revenue.collected).toBe(140_000)

    // Organisasi lain melihat nol.
    const other = await request(server()).get(`${API}/reports/profit?from=${today}&to=${today}`).set(auth(ownerBToken)).expect(200)
    expect(other.body).toMatchObject({ income: 0, expense: 0, net: 0, marginPercent: null })
  })

  it('menolak rentang laporan lebih dari satu tahun', async () => {
    const res = await request(server()).get(`${API}/reports/profit?from=2025-01-01&to=2026-06-01`).set(auth(ownerToken)).expect(400)
    expect(res.body.code).toBe('VALIDATION_FAILED')
  })
})
