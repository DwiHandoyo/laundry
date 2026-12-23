import { INestApplication } from '@nestjs/common'
import { OrderStatus } from '@prisma/client'
import request from 'supertest'
import type { PrismaService } from '../../src/prisma/prisma.service'
import { CardRateLimiter } from '../../src/modules/card-page/card-rate-limiter'
import { API, bootstrapTestApp, seedSecondOrganization, seedUsersAndServices } from './helpers'

describe('Halaman publik kartu stempel (e2e)', () => {
  let app: INestApplication
  let prisma: PrismaService
  let staffToken: string
  let ownerBToken: string
  let washId: string

  const server = () => app.getHttpServer()
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` })
  const login = async (email: string): Promise<string> =>
    (await request(server()).post(`${API}/auth/login`).send({ email, password: 'rahasia123' }).expect(200)).body.accessToken
  const createOrder = (phone: string, name = 'Andi <b>Wijaya</b>') =>
    request(server())
      .post(`${API}/orders`)
      .set(auth(staffToken))
      .send({ customer: { name, phone }, items: [{ serviceId: washId, quantity: 2, notes: 'catatan-rahasia' }] })
      .expect(201)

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
    staffToken = await login('staff@test.id')
    ownerBToken = await login('owner-b@test.id')
  })

  it('kode dari detail pelanggan membuka kartu dan riwayat — tanpa login, tanpa data sensitif', async () => {
    const order = await createOrder('081234567890')
    await prisma.order.update({
      where: { id: order.body.id },
      data: { status: OrderStatus.COMPLETED, completedAt: new Date() },
    })
    await createOrder('081299999999', 'Pelanggan Lain')

    const detail = await request(server())
      .get(`${API}/customers/${order.body.customer.id}`)
      .set(auth(staffToken))
      .expect(200)
    const code: string = detail.body.cardCode
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{10}$/)

    // Kode sama setiap kali diminta, dan ikut di detail pesanan untuk dicetak di invoice.
    const again = await request(server()).get(`${API}/orders/${order.body.id}`).set(auth(staffToken)).expect(200)
    expect(again.body.customerCardCode).toBe(code)

    // Huruf kecil dan tanda hubung diterima.
    const typed = `${code.slice(0, 5)}-${code.slice(5)}`.toLowerCase()
    const page = await request(server()).get(`/kartu/${typed}`).expect(200)
    expect(page.headers['content-type']).toContain('text/html')
    expect(page.headers['cache-control']).toBe('no-store')
    expect(page.headers['x-robots-tag']).toContain('noindex')
    expect(page.text).toContain('Laundry Uji')
    expect(page.text).toContain(order.body.orderNumber)
    expect(page.text).toContain('1</strong> dari 10 stempel')
    // Nama di-escape, dan data yang bukan untuk pelanggan tidak ikut.
    expect(page.text).toContain('Andi &lt;b&gt;Wijaya&lt;/b&gt;')
    expect(page.text).not.toContain('<b>Wijaya</b>')
    expect(page.text).not.toContain('81234567890')
    expect(page.text).not.toContain('catatan-rahasia')
    expect(page.text).not.toContain('Pelanggan Lain')
  })

  it('formulir kode, kode salah, ganti kode, dan isolasi organisasi', async () => {
    const order = await createOrder('081234567890')
    const customerId = order.body.customer.id
    const code: string = (await request(server()).get(`${API}/customers/${customerId}`).set(auth(staffToken)).expect(200))
      .body.cardCode

    expect((await request(server()).get('/kartu').expect(200)).text).toContain('name="kode"')
    const redirect = await request(server()).get(`/kartu?kode=${code.slice(0, 5)}-${code.slice(5)}`).expect(303)
    expect(redirect.headers.location).toBe(`/kartu/${code}`)
    await request(server()).get('/kartu?kode=abc').expect(400)
    await request(server()).get('/kartu/ZZZZZZZZZZ').expect(404)
    await request(server()).get('/kartu/bukan-kode-sama-sekali').expect(404)

    // Organisasi lain tidak bisa mengganti kode pelanggan ini.
    await request(server()).post(`${API}/customers/${customerId}/card-code`).set(auth(ownerBToken)).expect(404)

    const rotated = await request(server()).post(`${API}/customers/${customerId}/card-code`).set(auth(staffToken)).expect(200)
    expect(rotated.body.cardCode).not.toBe(code)
    await request(server()).get(`/kartu/${code}`).expect(404)
    await request(server()).get(`/kartu/${rotated.body.cardCode}`).expect(200)
  })

  it('percobaan berlebihan dari satu IP dibatasi', async () => {
    for (let i = 0; i < CardRateLimiter.LIMIT; i++) await request(server()).get('/kartu/ZZZZZZZZZZ')
    const blocked = await request(server()).get('/kartu/ZZZZZZZZZZ').expect(429)
    expect(blocked.headers['retry-after']).toBeDefined()
  })
})
