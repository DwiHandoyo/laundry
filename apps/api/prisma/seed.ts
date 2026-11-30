import { PrismaClient, Role } from '@prisma/client'
import * as argon2 from 'argon2'
import { DEFAULT_LABOR_RATES } from '../src/modules/labor/default-labor-rates'
import { DEFAULT_SERVICES } from '../src/modules/services/default-services'

const prisma = new PrismaClient()

async function main(): Promise<void> {
  const email = process.env.SEED_OWNER_EMAIL
  const password = process.env.SEED_OWNER_PASSWORD

  // Organisasi milik owner seed bila sudah ada; kalau belum, organisasi pertama di database
  // (mis. hasil migrasi data lama); kalau database kosong, buat baru.
  const existingOwner = email
    ? await prisma.user.findUnique({ where: { email }, select: { organizationId: true } })
    : null
  const organization =
    (existingOwner &&
      (await prisma.organization.findUnique({ where: { id: existingOwner.organizationId } }))) ??
    (await prisma.organization.findFirst({ orderBy: { createdAt: 'asc' } })) ??
    (await prisma.organization.create({
      data: { name: process.env.SEED_ORGANIZATION_NAME ?? 'Laundry Outlet' },
    }))
  console.log(`Organisasi: ${organization.name}`)

  for (const service of DEFAULT_SERVICES) {
    await prisma.service.upsert({
      where: { organizationId_code: { organizationId: organization.id, code: service.code } },
      update: {},
      create: { ...service, organizationId: organization.id },
    })
  }
  console.log(`Layanan: ${DEFAULT_SERVICES.length} baris siap.`)

  await prisma.laborRate.createMany({
    data: DEFAULT_LABOR_RATES.map((amount) => ({ amount, organizationId: organization.id })),
    skipDuplicates: true,
  })
  console.log(`Pilihan biaya karyawan: ${DEFAULT_LABOR_RATES.join(', ')}.`)

  // Kredensial owner berasal dari environment variable, tidak ditulis di dalam kode.
  if (!email || !password) {
    console.log('SEED_OWNER_EMAIL / SEED_OWNER_PASSWORD tidak diisi — akun owner dilewati.')
    return
  }

  if (existingOwner) {
    console.log(`Akun owner ${email} sudah ada.`)
    return
  }

  await prisma.user.create({
    data: {
      organizationId: organization.id,
      name: 'Pemilik',
      email,
      passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
      role: Role.OWNER,
    },
  })
  console.log(`Akun owner dibuat: ${email}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
