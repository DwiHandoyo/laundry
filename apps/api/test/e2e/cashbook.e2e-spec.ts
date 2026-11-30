import { INestApplication } from '@nestjs/common'
import ExcelJS from 'exceljs'
import request from 'supertest'
import { API, bootstrapTestApp, seedSecondOrganization, seedUsersAndServices } from './helpers'

const todayWib = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(),
  )

/** supertest: kumpulkan body biner apa adanya. */
const binary = ((res: NodeJS.ReadableStream, done: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = []
  res.on('data', (chunk: Buffer) => chunks.push(chunk))
  res.on('end', () => done(null, Buffer.concat(chunks)))
}) as unknown as Parameters<request.Test['parse']>[0]

describe('Cashbook & Excel export (e2e)', () => {
  let app: INestApplication
  let ownerToken: string
  let staffToken: string
  let ownerBToken: string
  let staffId: string
  let washId: string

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
    await seedSecondOrganization(app)
    ownerToken = await login('owner@test.id')
    staffToken = await login('staff@test.id')
    ownerBToken = await login('owner-b@test.id')
  })

  /** Satu pesanan selesai (bayar 70.000, upah 2 × 12.500) + satu pengeluaran 20.000. */
  async function seedDay(today: string) {
    const order = (await request(server())
      .post(`${API}/orders`)
      .set(auth(ownerToken))
      .send({
        customer: { name: 'Andi Wijaya', phone: '081234567890' },
        items: [{ serviceId: washId, quantity: 2, laborCost: 12_500, workerId: staffId }],
      })
      .expect(201)).body
    const step = (status: string) =>
      request(server()).patch(`${API}/orders/${order.id}/status`).set(auth(ownerToken)).send({ status }).expect(200)
    await step('IN_PROGRESS')
    await step('READY')
    await request(server()).patch(`${API}/orders/${order.id}/payment`).set(auth(staffToken)).send({ amount: 70_000, method: 'TRANSFER' }).expect(200)
    await step('COMPLETED')
    await request(server())
      .post(`${API}/expenses`)
      .set(auth(staffToken))
      .send({ category: 'SUPPLIES', amount: 20_000, spentOn: today, description: 'Sabun' })
      .expect(201)
    return order
  }

  it('buku kas memuat pembayaran, pengeluaran, dan upah — totalnya sama dengan laporan laba', async () => {
    const today = todayWib()
    const order = await seedDay(today)

    await request(server()).get(`${API}/reports/cashbook?from=${today}&to=${today}`).set(auth(staffToken)).expect(403)

    const res = await request(server()).get(`${API}/reports/cashbook?from=${today}&to=${today}`).set(auth(ownerToken)).expect(200)
    expect(res.body).toMatchObject({ totalIn: 70_000, totalOut: 45_000, net: 25_000 })
    expect(res.body.entries).toHaveLength(3)
    expect(res.body.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: 'PAYMENT', direction: 'IN', amount: 70_000, method: 'TRANSFER', order: { id: order.id, orderNumber: order.orderNumber }, person: 'Budi Santoso' }),
        expect.objectContaining({ source: 'EXPENSE', direction: 'OUT', amount: 20_000, category: 'SUPPLIES', description: 'Sabun' }),
        expect.objectContaining({ source: 'LABOR', direction: 'OUT', amount: 25_000, person: 'Budi Santoso' }),
      ]),
    )

    const profit = await request(server()).get(`${API}/reports/profit?from=${today}&to=${today}`).set(auth(ownerToken)).expect(200)
    expect(profit.body.net).toBe(res.body.net)

    const other = await request(server()).get(`${API}/reports/cashbook?from=${today}&to=${today}`).set(auth(ownerBToken)).expect(200)
    expect(other.body).toMatchObject({ totalIn: 0, totalOut: 0, entries: [] })
  })

  it('ekspor Excel: file .xlsx dengan sheet Buku Kas dan Ringkasan', async () => {
    const today = todayWib()
    await seedDay(today)

    await request(server()).get(`${API}/reports/cashbook.xlsx?from=${today}&to=${today}`).set(auth(staffToken)).expect(403)

    const res = await request(server())
      .get(`${API}/reports/cashbook.xlsx?from=${today}&to=${today}`)
      .set(auth(ownerToken))
      .buffer(true)
      .parse(binary)
      .expect(200)
    expect(res.headers['content-type']).toContain('spreadsheetml.sheet')
    expect(res.headers['content-disposition']).toContain(`Buku-Kas_${today}_${today}.xlsx`)

    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(res.body as unknown as ExcelJS.Buffer)
    const sheet = workbook.getWorksheet('Buku Kas')!
    expect(sheet.getCell('A1').value).toBe('Buku Kas — Laundry Uji')
    expect(sheet.getRow(4).getCell(8).value).toBe('Masuk')

    const kinds = [5, 6, 7].map((r) => sheet.getRow(r).getCell(3).value).sort()
    expect(kinds).toEqual(['Bahan & Sabun', 'Pembayaran pesanan', 'Upah karyawan'])
    const total = sheet.getRow(8)
    expect(total.getCell(1).value).toBe('Total')
    expect((total.getCell(10).value as { result: number }).result).toBe(25_000)

    const summary = workbook.getWorksheet('Ringkasan')!
    const labels = new Map<string, unknown>()
    summary.eachRow((row) => labels.set(String(row.getCell(1).value).trim(), row.getCell(2).value))
    expect(labels.get('Laba bersih')).toBe(25_000)
    expect(labels.get('Upah karyawan')).toBe(25_000)
    expect(labels.get('Budi Santoso (2 sepatu)')).toBe(25_000)
  })
})
