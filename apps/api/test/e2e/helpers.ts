import { configureApp } from '../../src/app.setup'
import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import * as argon2 from 'argon2'
import { Role, ServiceCategory, ServiceUnit } from '@laundry/shared'
import { AppModule } from '../../src/app.module'
import { PrismaService } from '../../src/prisma/prisma.service'

export interface TestContext {
  app: INestApplication
  prisma: PrismaService
  ownerToken: string
  staffToken: string
  ownerId: string
  staffId: string
}

export async function bootstrapTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
  const app = moduleRef.createNestApplication()
  configureApp(app)
  await app.init()
  return app
}

export async function seedUsersAndServices(app: INestApplication) {
  const prisma = app.get(PrismaService)
  await prisma.truncateAll()

  const organization = await prisma.organization.create({ data: { name: 'Laundry Uji' } })
  const organizationId = organization.id

  const passwordHash = await argon2.hash('rahasia123', { type: argon2.argon2id })
  const [owner, staff] = await Promise.all([
    prisma.user.create({
      data: { organizationId, name: 'Pemilik', email: 'owner@test.id', passwordHash, role: Role.OWNER },
    }),
    prisma.user.create({
      data: {
        organizationId,
        name: 'Budi Santoso',
        email: 'staff@test.id',
        passwordHash,
        role: Role.STAFF,
      },
    }),
  ])

  const wash = await prisma.service.create({
    data: {
      organizationId,
      code: 'SHOE_WASH_REGULAR',
      name: 'Cuci Sepatu Reguler',
      category: ServiceCategory.SHOE_LAUNDRY,
      unit: ServiceUnit.PAIR,
      price: 35_000,
      estimatedDays: 3,
    },
  })
  const glue = await prisma.service.create({
    data: {
      organizationId,
      code: 'REGLUE_SOLE',
      name: 'Reglue Sol',
      category: ServiceCategory.REGLUE,
      unit: ServiceUnit.PAIR,
      price: 50_000,
      estimatedDays: 3,
    },
  })
  const retired = await prisma.service.create({
    data: {
      organizationId,
      code: 'RETIRED_SERVICE',
      name: 'Layanan Nonaktif',
      category: ServiceCategory.OTHER,
      unit: ServiceUnit.ITEM,
      price: 10_000,
      estimatedDays: 1,
      isActive: false,
    },
  })

  return { prisma, organization, owner, staff, wash, glue, retired }
}

/**
 * Organisasi kedua yang sepenuhnya terpisah, dengan nama layanan, kode, dan nomor HP
 * pelanggan yang SAMA seperti organisasi pertama — untuk membuktikan isolasi data.
 */
export async function seedSecondOrganization(app: INestApplication) {
  const prisma = app.get(PrismaService)
  const organization = await prisma.organization.create({ data: { name: 'Laundry Pesaing' } })
  const organizationId = organization.id
  const passwordHash = await argon2.hash('rahasia123', { type: argon2.argon2id })

  const owner = await prisma.user.create({
    data: { organizationId, name: 'Pemilik B', email: 'owner-b@test.id', passwordHash, role: Role.OWNER },
  })
  const wash = await prisma.service.create({
    data: {
      organizationId,
      code: 'SHOE_WASH_REGULAR',
      name: 'Cuci Sepatu Reguler B',
      category: ServiceCategory.SHOE_LAUNDRY,
      unit: ServiceUnit.PAIR,
      price: 40_000,
      estimatedDays: 2,
    },
  })
  return { organization, owner, wash }
}

export const API = '/api/v1'
