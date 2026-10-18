import { INestApplication } from '@nestjs/common'
import request from 'supertest'
import { LOGO_MAX_BYTES } from '@laundry/shared'
import { PrismaService } from '../../src/prisma/prisma.service'
import { API, bootstrapTestApp, seedSecondOrganization, seedUsersAndServices } from './helpers'

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const fakePng = (size = 256) => Buffer.concat([PNG_SIGNATURE, Buffer.alloc(size - PNG_SIGNATURE.length, 1)])

describe('Organisasi & isolasi data (e2e)', () => {
  let app: INestApplication
  let prisma: PrismaService
  let ownerA: string
  let staffA: string
  let ownerB: string
  let washA: string
  let washB: string
  let ownerAId: string
  let staffAId: string

  const server = () => app.getHttpServer()
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` })
  const login = async (email: string) =>
    (await request(server()).post(`${API}/auth/login`).send({ email, password: 'rahasia123' }).expect(200))
      .body.accessToken as string

  beforeAll(async () => {
    app = await bootstrapTestApp()
  })
  afterAll(async () => {
    await app.close()
  })

  beforeEach(async () => {
    const a = await seedUsersAndServices(app)
    const b = await seedSecondOrganization(app)
    prisma = a.prisma
    washA = a.wash.id
    washB = b.wash.id
    ownerAId = a.owner.id
    staffAId = a.staff.id
    ownerA = await login('owner@test.id')
    staffA = await login('staff@test.id')
    ownerB = await login('owner-b@test.id')
  })

  /** Satu pesanan milik organisasi A, dibuat lewat API. */
  const createOrderA = async () =>
    (
      await request(server())
        .post(`${API}/orders`)
        .set(auth(ownerA))
        .send({
          customer: { name: 'Andi Wijaya', phone: '0812-3456-7890' },
          items: [{ serviceId: washA, quantity: 1 }],
        })
        .expect(201)
    ).body

  // ── Isolasi baca ──────────────────────────────────────────────────────────
  it('daftar pesanan, pelanggan, layanan, kalender, dan laporan tidak memuat data organisasi lain', async () => {
    await createOrderA()

    const orders = await request(server()).get(`${API}/orders`).set(auth(ownerB)).expect(200)
    expect(orders.body.data).toHaveLength(0)
    expect(orders.body.meta.total).toBe(0)

    const customers = await request(server()).get(`${API}/customers`).set(auth(ownerB)).expect(200)
    expect(customers.body.data).toHaveLength(0)

    const services = await request(server()).get(`${API}/services`).set(auth(ownerB)).expect(200)
    expect(services.body.data.map((s: { id: string }) => s.id)).toEqual([washB])

    const today = new Date().toISOString().slice(0, 10)
    const counts = await request(server())
      .get(`${API}/orders/daily-counts?from=2020-01-01&to=2020-02-01`)
      .set(auth(ownerB))
      .expect(200)
    expect(counts.body.data).toEqual([])

    const summary = await request(server())
      .get(`${API}/reports/daily-summary?date=${today}`)
      .set(auth(ownerB))
      .expect(200)
    expect(summary.body.newOrders).toBe(0)
    expect(summary.body.revenue.outstanding).toBe(0)
    expect(Object.values(summary.body.ordersByStatus).every((n) => n === 0)).toBe(true)
  })

  it('akses langsung ke data organisasi lain lewat ID dijawab 404, bukan 403', async () => {
    const order = await createOrderA()
    const customerId = order.customer.id

    // Dibuat lazily: supertest membuka port sementara saat request dibuat dan menutupnya
    // setelah selesai, jadi request tidak boleh disiapkan jauh sebelum dijalankan.
    const attempts: Array<[string, () => request.Test]> = [
      ['GET order', () => request(server()).get(`${API}/orders/${order.id}`)],
      ['PATCH status', () => request(server()).patch(`${API}/orders/${order.id}/status`).send({ status: 'IN_PROGRESS' })],
      ['PATCH payment', () => request(server()).patch(`${API}/orders/${order.id}/payment`).send({ amount: 1000, method: 'CASH' })],
      ['GET customer', () => request(server()).get(`${API}/customers/${customerId}`)],
      ['PATCH customer', () => request(server()).patch(`${API}/customers/${customerId}`).send({ name: 'Diubah' })],
      ['GET service', () => request(server()).get(`${API}/services/${washA}`)],
      ['PATCH service', () => request(server()).patch(`${API}/services/${washA}`).send({ price: 1 })],
      ['PATCH user', () => request(server()).patch(`${API}/users/${staffAId}`).send({ isActive: false })],
    ]
    for (const [label, attempt] of attempts) {
      const res = await attempt().set(auth(ownerB))
      expect({ label, status: res.status, code: res.body.code }).toEqual({
        label,
        status: 404,
        code: 'RESOURCE_NOT_FOUND',
      })
    }

    // Tidak ada yang berubah di organisasi A.
    const fresh = await prisma.order.findUniqueOrThrow({ where: { id: order.id } })
    expect(fresh.status).toBe('RECEIVED')
    expect(fresh.paidAmount).toBe(0)
    expect((await prisma.service.findUniqueOrThrow({ where: { id: washA } })).price).toBe(35_000)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: staffAId } })).isActive).toBe(true)
  })

  it('pesanan tidak bisa memakai layanan atau pelanggan milik organisasi lain', async () => {
    const order = await createOrderA()

    const foreignService = await request(server())
      .post(`${API}/orders`)
      .set(auth(ownerB))
      .send({ customer: { name: 'Rina', phone: '081298765432' }, items: [{ serviceId: washA, quantity: 1 }] })
    expect(foreignService.status).toBe(404)

    const foreignCustomer = await request(server())
      .post(`${API}/orders`)
      .set(auth(ownerB))
      .send({ customerId: order.customer.id, items: [{ serviceId: washB, quantity: 1 }] })
    expect(foreignCustomer.status).toBe(404)

    // Ditolak seluruhnya — termasuk pelanggan inline "Rina" yang tidak boleh tersimpan.
    const orgB = await prisma.user.findUniqueOrThrow({ where: { email: 'owner-b@test.id' } })
    expect(await prisma.order.count({ where: { organizationId: orgB.organizationId } })).toBe(0)
    expect(await prisma.customer.count({ where: { organizationId: orgB.organizationId } })).toBe(0)
  })

  it('nomor HP pelanggan, kode layanan, dan nomor pesanan boleh sama di organisasi berbeda', async () => {
    const a = await createOrderA()
    const b = await request(server())
      .post(`${API}/orders`)
      .set(auth(ownerB))
      .send({
        customer: { name: 'Andi di B', phone: '0812-3456-7890' },
        items: [{ serviceId: washB, quantity: 1 }],
      })
      .expect(201)

    expect(b.body.customer.id).not.toBe(a.customer.id)
    expect(b.body.customer.name).toBe('Andi di B')
    // Urutan nomor terpisah: keduanya pesanan pertama hari ini di organisasinya.
    expect(a.orderNumber.endsWith('-001')).toBe(true)
    expect(b.body.orderNumber.endsWith('-001')).toBe(true)

    const createService = await request(server())
      .post(`${API}/services`)
      .set(auth(ownerB))
      .send({ code: 'REGLUE_SOLE', name: 'Reglue', category: 'REGLUE', price: 1000 })
    expect(createService.status).toBe(201)
  })

  it('daftar akun hanya berisi anggota organisasi sendiri, dan akun baru masuk ke organisasi pembuat', async () => {
    const created = await request(server())
      .post(`${API}/users`)
      .set(auth(ownerB))
      .send({ name: 'Staff B', email: 'staff-b@test.id', password: 'rahasia123', role: 'STAFF' })
      .expect(201)

    const listB = await request(server()).get(`${API}/users`).set(auth(ownerB)).expect(200)
    expect(listB.body.data.map((u: { email: string }) => u.email).sort()).toEqual([
      'owner-b@test.id',
      'staff-b@test.id',
    ])

    const listA = await request(server()).get(`${API}/users`).set(auth(ownerA)).expect(200)
    expect(listA.body.data.map((u: { id: string }) => u.id)).not.toContain(created.body.id)
  })

  // ── Pendaftaran ───────────────────────────────────────────────────────────
  it('pendaftaran membuat organisasi, owner pertama, dan layanan awal sekaligus', async () => {
    const res = await request(server())
      .post(`${API}/auth/register`)
      .send({
        organizationName: 'Laundry Baru',
        name: 'Rina Kartika',
        email: 'rina@baru.id',
        password: 'rahasia123',
      })
      .expect(201)

    expect(res.body.accessToken).toBeTruthy()
    expect(res.body.user.role).toBe('OWNER')
    expect(res.body.user.organization.name).toBe('Laundry Baru')
    expect(JSON.stringify(res.body)).not.toContain('passwordHash')

    const services = await request(server())
      .get(`${API}/services`)
      .set(auth(res.body.accessToken))
      .expect(200)
    expect(services.body.data).toHaveLength(6)

    // Organisasi baru tidak melihat data organisasi lain.
    await createOrderA()
    const orders = await request(server()).get(`${API}/orders`).set(auth(res.body.accessToken)).expect(200)
    expect(orders.body.data).toHaveLength(0)
  })

  it('pendaftaran dengan email terdaftar ditolak dan tidak meninggalkan organisasi yatim', async () => {
    const before = await prisma.organization.count()
    const res = await request(server())
      .post(`${API}/auth/register`)
      .send({ organizationName: 'Dobel', name: 'X', email: 'owner@test.id', password: 'rahasia123' })
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('USER_EMAIL_TAKEN')
    expect(await prisma.organization.count()).toBe(before)
  })

  it('login dan /auth/me menyertakan organisasi pengguna', async () => {
    const loginRes = await request(server())
      .post(`${API}/auth/login`)
      .send({ email: 'staff@test.id', password: 'rahasia123' })
      .expect(200)
    expect(loginRes.body.user.organization.name).toBe('Laundry Uji')

    const me = await request(server()).get(`${API}/auth/me`).set(auth(staffA)).expect(200)
    expect(me.body.organization.name).toBe('Laundry Uji')
  })

  // ── Owner terakhir ────────────────────────────────────────────────────────
  it('owner aktif terakhir tidak bisa diturunkan atau dinonaktifkan', async () => {
    const demote = await request(server())
      .patch(`${API}/users/${ownerAId}`)
      .set(auth(ownerA))
      .send({ role: 'STAFF' })
    expect(demote.status).toBe(422)
    expect(demote.body.code).toBe('LAST_OWNER')

    const deactivate = await request(server())
      .patch(`${API}/users/${ownerAId}`)
      .set(auth(ownerA))
      .send({ isActive: false })
    expect(deactivate.body.code).toBe('LAST_OWNER')
  })

  it('setelah ada owner kedua, owner pertama boleh diturunkan', async () => {
    await request(server())
      .patch(`${API}/users/${staffAId}`)
      .set(auth(ownerA))
      .send({ role: 'OWNER' })
      .expect(200)

    const demote = await request(server())
      .patch(`${API}/users/${ownerAId}`)
      .set(auth(ownerA))
      .send({ role: 'STAFF' })
      .expect(200)
    expect(demote.body.role).toBe('STAFF')
  })

  // ── Profil organisasi ─────────────────────────────────────────────────────
  it('semua anggota bisa melihat profil organisasi, hanya OWNER yang bisa mengubah', async () => {
    const view = await request(server()).get(`${API}/organization`).set(auth(staffA)).expect(200)
    expect(view.body).toMatchObject({ name: 'Laundry Uji', logoUpdatedAt: null, bankAccounts: [] })

    const staffEdit = await request(server())
      .patch(`${API}/organization`)
      .set(auth(staffA))
      .send({ name: 'Dibajak' })
    expect(staffEdit.status).toBe(403)

    const ownerEdit = await request(server())
      .patch(`${API}/organization`)
      .set(auth(ownerA))
      .send({ name: 'Laundry Bersih', address: 'Jl. Melati 1', phone: '0812-1111-2222' })
      .expect(200)
    expect(ownerEdit.body).toMatchObject({
      name: 'Laundry Bersih',
      address: 'Jl. Melati 1',
      phone: '+6281211112222',
    })
  })

  it('rekening bank: tambah, ubah, hapus — dan tidak bisa disentuh organisasi lain', async () => {
    const added = await request(server())
      .post(`${API}/organization/bank-accounts`)
      .set(auth(ownerA))
      .send({ bankName: 'BCA', accountNumber: '1234567890', accountHolder: 'Laundry Uji' })
      .expect(201)
    const id = added.body.id

    await request(server())
      .patch(`${API}/organization/bank-accounts/${id}`)
      .set(auth(ownerA))
      .send({ bankName: 'BCA Syariah' })
      .expect(200)

    const foreignDelete = await request(server())
      .delete(`${API}/organization/bank-accounts/${id}`)
      .set(auth(ownerB))
    expect(foreignDelete.status).toBe(404)

    const profile = await request(server()).get(`${API}/organization`).set(auth(staffA)).expect(200)
    expect(profile.body.bankAccounts).toEqual([
      { id, bankName: 'BCA Syariah', accountNumber: '1234567890', accountHolder: 'Laundry Uji' },
    ])

    await request(server()).delete(`${API}/organization/bank-accounts/${id}`).set(auth(ownerA)).expect(204)
    const after = await request(server()).get(`${API}/organization`).set(auth(ownerA)).expect(200)
    expect(after.body.bankAccounts).toEqual([])
  })

  it('logo: unggah PNG, dilayani kembali apa adanya, dan hanya terlihat oleh organisasinya', async () => {
    const png = fakePng()
    const upload = await request(server())
      .put(`${API}/organization/logo`)
      .set(auth(ownerA))
      .attach('file', png, { filename: 'logo.png', contentType: 'image/png' })
      .expect(200)
    expect(upload.body.logoUpdatedAt).toBeTruthy()

    const served = await request(server())
      .get(`${API}/organization/logo`)
      .set(auth(staffA))
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = []
        res.on('data', (c: Buffer) => chunks.push(c))
        res.on('end', () => cb(null, Buffer.concat(chunks)))
      })
      .expect(200)
    expect(served.headers['content-type']).toBe('image/png')
    expect(Buffer.compare(served.body as Buffer, png)).toBe(0)

    await request(server()).get(`${API}/organization/logo`).set(auth(ownerB)).expect(404)

    await request(server()).delete(`${API}/organization/logo`).set(auth(ownerA)).expect(200)
    await request(server()).get(`${API}/organization/logo`).set(auth(ownerA)).expect(404)
  })

  it('logo ditolak bila bukan gambar (walau mengaku image/png) atau melebihi 512 KB', async () => {
    const notImage = await request(server())
      .put(`${API}/organization/logo`)
      .set(auth(ownerA))
      .attach('file', Buffer.from('<script>alert(1)</script>'), {
        filename: 'logo.png',
        contentType: 'image/png',
      })
    expect(notImage.status).toBe(422)
    expect(notImage.body.code).toBe('LOGO_INVALID')

    const tooLarge = await request(server())
      .put(`${API}/organization/logo`)
      .set(auth(ownerA))
      .attach('file', fakePng(LOGO_MAX_BYTES + 1), { filename: 'logo.png', contentType: 'image/png' })
    expect(tooLarge.status).toBe(413)
    expect(tooLarge.body.code).toBe('LOGO_TOO_LARGE')

    const staffUpload = await request(server())
      .put(`${API}/organization/logo`)
      .set(auth(staffA))
      .attach('file', fakePng(), { filename: 'logo.png', contentType: 'image/png' })
    expect(staffUpload.status).toBe(403)
  })
})
