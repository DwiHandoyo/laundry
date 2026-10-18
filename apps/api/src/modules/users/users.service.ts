import { Injectable } from '@nestjs/common'
import { Role, type User } from '@prisma/client'
import type { CreateUserInput, UpdateUserInput, UserResponse } from '@laundry/shared'
import { AppException } from '../../common/exceptions/app.exception'
import { normalizePhone } from '../../common/utils/phone'
import { PrismaService } from '../../prisma/prisma.service'
import { AuthService } from '../auth/auth.service'

/** passwordHash sengaja tidak pernah ikut — mapper ini satu-satunya jalan keluar entity User. */
export function toUserResponse(u: User): UserResponse {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    isActive: u.isActive,
  }
}

/**
 * Akun selalu dibuat di organisasi pemanggil. Email dan nomor HP tetap unik secara global,
 * karena login memakai email tanpa memilih organisasi.
 */
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(organizationId: string): Promise<{ data: UserResponse[] }> {
    const users = await this.prisma.user.findMany({
      where: { organizationId },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    })
    return { data: users.map(toUserResponse) }
  }

  async create(organizationId: string, input: CreateUserInput): Promise<UserResponse> {
    const phone = input.phone ? normalizePhone(input.phone) : null
    if (await this.prisma.user.findUnique({ where: { email: input.email } })) {
      throw new AppException('USER_EMAIL_TAKEN')
    }
    if (phone && (await this.prisma.user.findUnique({ where: { phone } }))) {
      throw new AppException('USER_PHONE_TAKEN')
    }

    const user = await this.prisma.user.create({
      data: {
        organizationId,
        name: input.name,
        email: input.email,
        phone,
        passwordHash: await AuthService.hashPassword(input.password),
        role: input.role,
      },
    })
    return toUserResponse(user)
  }

  /**
   * Akun tidak pernah dihapus, hanya isActive=false, agar Order.createdById tetap utuh.
   * Owner aktif terakhir tidak boleh diturunkan atau dinonaktifkan — organisasi tanpa
   * pemilik tidak bisa lagi mengelola akun, layanan, maupun profilnya.
   */
  async update(organizationId: string, id: string, input: UpdateUserInput): Promise<UserResponse> {
    const phone =
      input.phone === undefined ? undefined : input.phone ? normalizePhone(input.phone) : null

    const user = await this.prisma.$transaction(async (tx) => {
      // Kunci baris owner aktif organisasi ini, supaya dua owner yang saling menurunkan
      // secara bersamaan tidak bisa sama-sama lolos pengecekan di bawah.
      const owners = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "users"
        WHERE "organizationId" = ${organizationId}::uuid AND "role" = 'OWNER' AND "isActive" = true
        FOR UPDATE
      `

      const existing = await tx.user.findFirst({ where: { id, organizationId } })
      if (!existing) throw new AppException('RESOURCE_NOT_FOUND')

      const losesOwnership =
        existing.role === Role.OWNER &&
        existing.isActive &&
        ((input.role !== undefined && input.role !== Role.OWNER) || input.isActive === false)
      if (losesOwnership && owners.length <= 1) throw new AppException('LAST_OWNER')

      if (phone) {
        const clash = await tx.user.findUnique({ where: { phone } })
        if (clash && clash.id !== id) throw new AppException('USER_PHONE_TAKEN')
      }

      return tx.user.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(phone !== undefined ? { phone } : {}),
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      })
    })
    return toUserResponse(user)
  }
}
