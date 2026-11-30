import { INestApplication } from '@nestjs/common'
import request from 'supertest'
import { API, bootstrapTestApp, seedSecondOrganization, seedUsersAndServices } from './helpers'

const todayWib = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(),
  )

describe('Labor cost per item (e2e)', () => {
  let app: INestApplication
  let ownerToken: string
  let staffToken: string
  let ownerBToken: string
  let staffId: string
  let ownerBId: string
  let washId: string
  let glueId: string

  const server = () => app.getHttpServer()
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` })
  const login = async (email: string): Promise<string> => {
    const res = await request(server()).post(`${API}/auth/login`).send({ email, password: 'rahasia123' }).expect(200)
    return res.body.accessToken
  }

  beforeAll(async () => {
    app = await bootstrapTestApp()
  })

  afterAll(async () => {
    await app.close()
  })

  beforeEach(async () => {
    const seeded = await seedUsersAndServices(app)
    staffId = seeded.staff.id
    washId = seeded.wash.id
    glueId = seeded.glue.id
    const second = await seedSecondOrganization(app)
    ownerBId = second.owner.id
    ownerToken = await login('owner@test.id')
    staffToken = await login('staff@test.id')
    ownerBToken = await login('owner-b@test.id')
  })

  it('daftar pilihan biaya: hanya owner, tanpa duplikat, terisolasi per organisasi', async () => {
    await request(server()).get(`${API}/labor-rates`).set(auth(staffToken)).expect(403)
    await request(server()).post(`${API}/labor-rates`).set(auth(staffToken)).send({ amount: 10_000 }).expect(403)

    for (const amount of [15_000, 10_000, 12_500]) {
      await request(server()).post(`${API}/labor-rates`).set(auth(ownerToken)).send({ amount }).expect(201)
    }
    const dup = await request(server()).post(`${API}/labor-rates`).set(auth(ownerToken)).send({ amount: 12_500 }).expect(409)
    expect(dup.body.code).toBe('LABOR_RATE_TAKEN')

    const list = await request(server()).get(`${API}/labor-rates`).set(auth(ownerToken)).expect(200)
    expect(list.body.data.map((r: { amount: number }) => r.amount)).toEqual([10_000, 12_500, 15_000])

    const other = await request(server()).get(`${API}/labor-rates`).set(auth(ownerBToken)).expect(200)
    expect(other.body.data).toEqual([])
    await request(server()).delete(`${API}/labor-rates/${list.body.data[0].id}`).set(auth(ownerBToken)).expect(404)

    await request(server()).delete(`${API}/labor-rates/${list.body.data[0].id}`).set(auth(ownerToken)).expect(204)
    const after = await request(server()).get(`${API}/labor-rates`).set(auth(ownerToken)).expect(200)
    expect(after.body.data).toHaveLength(2)
  })

  it('staff tidak bisa mengisi maupun melihat biaya karyawan', async () => {
    const forbidden = await request(server())
      .post(`${API}/orders`)
      .set(auth(staffToken))
      .send({ customer: { name: 'Andi', phone: '081234567890' }, items: [{ serviceId: washId, quantity: 1, laborCost: 10_000 }] })
      .expect(403)
    expect(forbidden.body.code).toBe('FORBIDDEN_ROLE')

    const created = await request(server())
      .post(`${API}/orders`)
      .set(auth(ownerToken))
      .send({
        customer: { name: 'Andi', phone: '081234567890' },
        items: [{ serviceId: washId, quantity: 2, laborCost: 12_500, workerId: staffId }],
      })
      .expect(201)
    expect(created.body.items[0]).toMatchObject({ laborCost: 12_500, worker: { id: staffId, name: 'Budi Santoso' } })

    const asStaff = await request(server()).get(`${API}/orders/${created.body.id}`).set(auth(staffToken)).expect(200)
    expect(asStaff.body.items[0]).not.toHaveProperty('laborCost')
    expect(asStaff.body.items[0]).not.toHaveProperty('worker')

    const itemId = created.body.items[0].id
    await request(server())
      .patch(`${API}/orders/${created.body.id}/items/${itemId}/labor`)
      .set(auth(staffToken))
      .send({ laborCost: 1, workerId: null })
      .expect(403)
  })

  it('owner mengatur biaya item belakangan; karyawan organisasi lain dan pesanan batal ditolak', async () => {
    const created = await request(server())
      .post(`${API}/orders`)
      .set(auth(staffToken))
      .send({ customer: { name: 'Andi', phone: '081234567890' }, items: [{ serviceId: washId, quantity: 3 }] })
      .expect(201)
    const orderId = created.body.id
    const itemId = created.body.items[0].id
    const labor = (body: Record<string, unknown>, token = ownerToken) =>
      request(server()).patch(`${API}/orders/${orderId}/items/${itemId}/labor`).set(auth(token)).send(body)

    const updated = await labor({ laborCost: 15_000, workerId: staffId }).expect(200)
    expect(updated.body.items[0]).toMatchObject({ laborCost: 15_000, worker: { id: staffId } })

    await labor({ laborCost: 15_000, workerId: ownerBId }).expect(404)
    await labor({ laborCost: 10_000, workerId: staffId }, ownerBToken).expect(404)

    const cleared = await labor({ laborCost: null, workerId: null }).expect(200)
    expect(cleared.body.items[0]).toMatchObject({ laborCost: null, worker: null })

    await request(server()).patch(`${API}/orders/${orderId}/status`).set(auth(ownerToken)).send({ status: 'CANCELLED', note: 'Batal' }).expect(200)
    expect((await labor({ laborCost: 10_000, workerId: null }).expect(422)).body.code).toBe('ORDER_ALREADY_FINAL')
  })

  it('owner mengganti karyawan saat Mulai Kerjakan dalam satu request; staff ditolak', async () => {
    const created = await request(server())
      .post(`${API}/orders`)
      .set(auth(ownerToken))
      .send({
        customer: { name: 'Andi', phone: '081234567890' },
        items: [
          { serviceId: washId, quantity: 1, laborCost: 10_000, workerId: staffId },
          { serviceId: glueId, quantity: 1 },
        ],
      })
      .expect(201)
    const [wash, glue] = created.body.items
    const ownerId = (await request(server()).get(`${API}/auth/me`).set(auth(ownerToken)).expect(200)).body.id
    const start = (body: Record<string, unknown>, token = ownerToken) =>
      request(server()).patch(`${API}/orders/${created.body.id}/status`).set(auth(token)).send(body)

    const denied = await start({ status: 'IN_PROGRESS', itemWorkers: [{ itemId: wash.id, workerId: null }] }, staffToken).expect(403)
    expect(denied.body.code).toBe('FORBIDDEN_ROLE')

    // Karyawan organisasi lain → seluruh request gagal, status tidak berubah.
    await start({ status: 'IN_PROGRESS', itemWorkers: [{ itemId: wash.id, workerId: ownerBId }] }).expect(404)
    const unchanged = await request(server()).get(`${API}/orders/${created.body.id}`).set(auth(ownerToken)).expect(200)
    expect(unchanged.body.status).toBe('RECEIVED')

    const started = await start({
      status: 'IN_PROGRESS',
      itemWorkers: [
        { itemId: wash.id, workerId: ownerId },
        { itemId: glue.id, workerId: staffId },
      ],
    }).expect(200)
    expect(started.body.status).toBe('IN_PROGRESS')
    expect(started.body.items[0]).toMatchObject({ laborCost: 10_000, worker: { id: ownerId } }) // biaya tidak tersentuh
    expect(started.body.items[1]).toMatchObject({ laborCost: null, worker: { id: staffId } })
  })

  it('biaya karyawan pesanan SELESAI mengurangi laba bersih, dengan rekap per karyawan', async () => {
    const today = todayWib()
    const created = await request(server())
      .post(`${API}/orders`)
      .set(auth(ownerToken))
      .send({
        customer: { name: 'Andi', phone: '081234567890' },
        items: [
          { serviceId: washId, quantity: 2, laborCost: 12_500, workerId: staffId }, // 70.000, upah 25.000
          { serviceId: glueId, quantity: 1 }, // 50.000, upah belum diisi
        ],
      })
      .expect(201)
    const id = created.body.id
    const step = (status: string) =>
      request(server()).patch(`${API}/orders/${id}/status`).set(auth(ownerToken)).send({ status }).expect(200)

    const report = () => request(server()).get(`${API}/reports/profit?from=${today}&to=${today}`).set(auth(ownerToken)).expect(200)

    // Belum selesai → upah belum diakui.
    await step('IN_PROGRESS')
    expect((await report()).body.labor).toBe(0)

    await step('READY')
    await request(server()).patch(`${API}/orders/${id}/payment`).set(auth(ownerToken)).send({ amount: 120_000, method: 'CASH' }).expect(200)
    await step('COMPLETED')
    await request(server()).post(`${API}/expenses`).set(auth(ownerToken)).send({ category: 'SUPPLIES', amount: 20_000, spentOn: today }).expect(201)

    const body = (await report()).body
    expect(body).toMatchObject({
      income: 120_000,
      expense: 20_000,
      labor: 25_000,
      net: 75_000,
      laborMissingItems: 1,
      laborByWorker: [{ worker: { id: staffId, name: 'Budi Santoso' }, pairs: 2, amount: 25_000 }],
      series: [{ period: today, income: 120_000, expense: 20_000, labor: 25_000 }],
    })
  })
})
