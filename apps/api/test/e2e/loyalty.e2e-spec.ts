import { INestApplication } from '@nestjs/common'
import { OrderStatus, ServiceCategory, ServiceUnit } from '@prisma/client'
import request from 'supertest'
import type { PrismaService } from '../../src/prisma/prisma.service'
import { API, bootstrapTestApp, seedUsersAndServices } from './helpers'

describe('Kartu stempel (e2e)', () => {
  let app: INestApplication
  let prisma: PrismaService
  let ownerToken: string
  let staffToken: string
  let deepId: string
  let washId: string
  let customerId: string

  const server = () => app.getHttpServer()
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` })
  const login = async (email: string): Promise<string> => {
    const res = await request(server()).post(`${API}/auth/login`).send({ email, password: 'rahasia123' }).expect(200)
    return res.body.accessToken
  }
  const order = (items: object[], token = staffToken, extra: object = {}) =>
    request(server()).post(`${API}/orders`).set(auth(token)).send({ customerId, items, ...extra })
  /** Jalur status lengkap tidak relevan di sini; langsung tandai selesai. */
  const markCompleted = (id: string) =>
    prisma.order.update({ where: { id }, data: { status: OrderStatus.COMPLETED, completedAt: new Date() } })
  const loyalty = async () =>
    (await request(server()).get(`${API}/customers/${customerId}`).set(auth(staffToken)).expect(200)).body.loyalty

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
    const deep = await prisma.service.create({
      data: {
        organizationId: seeded.organization.id,
        code: 'SHOE_WASH_DEEP',
        name: 'Deep Clean',
        category: ServiceCategory.SHOE_LAUNDRY,
        unit: ServiceUnit.PAIR,
        price: 75_000,
        estimatedDays: 4,
      },
    })
    deepId = deep.id
    const customer = await prisma.customer.create({
      data: { organizationId: seeded.organization.id, name: 'Andi', phone: '+6281234567890' },
    })
    customerId = customer.id
    ownerToken = await login('owner@test.id')
    staffToken = await login('staff@test.id')
  })

  /** Buat n pesanan selesai (masing-masing 1 stempel). */
  const completeOrders = async (n: number) => {
    for (let i = 0; i < n; i++) {
      const res = await order([{ serviceId: washId, quantity: 1 }]).expect(201)
      await markCompleted(res.body.id)
    }
  }

  it('1 pesanan selesai = 1 stempel, tanpa melihat jumlah pasang atau jenis layanan', async () => {
    expect(await loyalty()).toMatchObject({ stamps: 0, target: 10, rewardsAvailable: 0, voucherValue: 50_000 })

    const big = await order([{ serviceId: deepId, quantity: 5 }, { serviceId: washId, quantity: 3 }]).expect(201)
    await markCompleted(big.body.id)
    await order([{ serviceId: washId, quantity: 1 }]).expect(201) // belum selesai: belum dapat stempel
    expect(await loyalty()).toMatchObject({ stamps: 1, earnedStamps: 1 })

    await completeOrders(8)
    expect(await loyalty()).toMatchObject({ stamps: 9, rewardsAvailable: 0 })
    const tooEarly = await order([{ serviceId: washId, quantity: 2 }], staffToken, { voucherCount: 1 }).expect(422)
    expect(tooEarly.body.code).toBe('LOYALTY_REWARD_UNAVAILABLE')

    await completeOrders(1)
    expect(await loyalty()).toMatchObject({ stamps: 0, rewardsAvailable: 1, freeServiceName: 'Deep Clean' })
  })

  it('hadiah ditukar gratis 1 pasang Deep Clean', async () => {
    await completeOrders(10)

    const wrongService = await order([{ serviceId: washId, quantity: 1, freeQuantity: 1 }]).expect(422)
    expect(wrongService.body.code).toBe('LOYALTY_NOT_ELIGIBLE')

    const redeemed = await order([{ serviceId: deepId, quantity: 2, freeQuantity: 1 }]).expect(201)
    expect(redeemed.body.items[0]).toMatchObject({ quantity: 2, freeQuantity: 1, subtotal: 75_000 })
    expect(redeemed.body.total).toBe(75_000)

    // Hadiah langsung terpakai sejak pesanan dibuat, jadi tidak bisa dipakai dua kali.
    expect(await loyalty()).toMatchObject({ rewardsAvailable: 0, redeemedRewards: 1 })
    const twice = await order([{ serviceId: washId, quantity: 2 }], staffToken, { voucherCount: 1 }).expect(422)
    expect(twice.body.code).toBe('LOYALTY_REWARD_UNAVAILABLE')

    // Pesanan penukaran yang masih ada tagihannya tetap memberi stempel.
    await markCompleted(redeemed.body.id)
    const detail = await request(server()).get(`${API}/orders/${redeemed.body.id}`).set(auth(staffToken)).expect(200)
    expect(detail.body.loyalty).toMatchObject({ stamps: 1, rewardsAvailable: 0 })
  })

  it('hadiah ditukar voucher Rp50.000; dibatalkan = hadiah kembali; gratis penuh tidak memberi stempel', async () => {
    await completeOrders(20)
    expect(await loyalty()).toMatchObject({ rewardsAvailable: 2 })

    const voucher = await order([{ serviceId: deepId, quantity: 1 }], staffToken, { voucherCount: 1 }).expect(201)
    expect(voucher.body).toMatchObject({ subtotal: 75_000, voucherCount: 1, voucherDiscount: 50_000, total: 25_000 })

    // Tagihan di bawah Rp50.000: potongan dibatasi tagihan, langsung lunas.
    const small = await order([{ serviceId: washId, quantity: 1 }], staffToken, { voucherCount: 1 }).expect(201)
    expect(small.body).toMatchObject({ subtotal: 35_000, voucherDiscount: 35_000, total: 0, paymentStatus: 'PAID' })
    expect(await loyalty()).toMatchObject({ rewardsAvailable: 0 })

    await request(server())
      .patch(`${API}/orders/${voucher.body.id}/status`)
      .set(auth(ownerToken))
      .send({ status: 'CANCELLED', note: 'Batal' })
      .expect(200)
    expect(await loyalty()).toMatchObject({ rewardsAvailable: 1 })

    await markCompleted(small.body.id)
    expect(await loyalty()).toMatchObject({ earnedStamps: 20 })

    await order([{ serviceId: deepId, quantity: 1, freeQuantity: 2 }]).expect(400)
  })
})
