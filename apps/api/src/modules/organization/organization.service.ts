import { Injectable } from '@nestjs/common'
import type { OrganizationBankAccount } from '@prisma/client'
import {
  LOGO_MAX_BYTES,
  type BankAccountResponse,
  type CreateBankAccountInput,
  type OrganizationResponse,
  type UpdateBankAccountInput,
  type UpdateOrganizationInput,
} from '@laundry/shared'
import { AppException } from '../../common/exceptions/app.exception'
import { normalizePhone } from '../../common/utils/phone'
import { PrismaService } from '../../prisma/prisma.service'
import { detectLogoMimeType } from './logo-image'

function toBankAccountResponse(a: OrganizationBankAccount): BankAccountResponse {
  return {
    id: a.id,
    bankName: a.bankName,
    accountNumber: a.accountNumber,
    accountHolder: a.accountHolder,
  }
}

/** Profil organisasi pemanggil. Tidak ada endpoint yang menerima organizationId dari client. */
@Injectable()
export class OrganizationService {
  constructor(private readonly prisma: PrismaService) {}

  async get(organizationId: string): Promise<OrganizationResponse> {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      include: {
        bankAccounts: { orderBy: { createdAt: 'asc' } },
        // Hanya cap waktunya — byte gambar dilayani terpisah lewat GET /organization/logo.
        logo: { select: { updatedAt: true } },
      },
    })
    if (!org) throw new AppException('RESOURCE_NOT_FOUND')

    return {
      id: org.id,
      name: org.name,
      address: org.address,
      phone: org.phone,
      logoUpdatedAt: org.logo?.updatedAt.toISOString() ?? null,
      bankAccounts: org.bankAccounts.map(toBankAccountResponse),
    }
  }

  async update(organizationId: string, input: UpdateOrganizationInput): Promise<OrganizationResponse> {
    await this.prisma.organization.update({
      where: { id: organizationId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.address !== undefined ? { address: input.address || null } : {}),
        ...(input.phone !== undefined
          ? { phone: input.phone ? normalizePhone(input.phone) : null }
          : {}),
      },
    })
    return this.get(organizationId)
  }

  // --- Logo

  async getLogo(organizationId: string): Promise<{ data: Buffer; mimeType: string; updatedAt: Date }> {
    const logo = await this.prisma.organizationLogo.findUnique({ where: { organizationId } })
    if (!logo) throw new AppException('RESOURCE_NOT_FOUND')
    return { data: Buffer.from(logo.data), mimeType: logo.mimeType, updatedAt: logo.updatedAt }
  }

  async setLogo(organizationId: string, file: Buffer | undefined): Promise<OrganizationResponse> {
    if (!file || file.length === 0) throw new AppException('LOGO_INVALID')
    if (file.length > LOGO_MAX_BYTES) {
      throw new AppException('LOGO_TOO_LARGE', { maxBytes: LOGO_MAX_BYTES, size: file.length })
    }
    const mimeType = detectLogoMimeType(file)
    if (!mimeType) throw new AppException('LOGO_INVALID')

    const data = Uint8Array.from(file)
    await this.prisma.organizationLogo.upsert({
      where: { organizationId },
      create: { organizationId, data, mimeType },
      update: { data, mimeType },
    })
    return this.get(organizationId)
  }

  async removeLogo(organizationId: string): Promise<OrganizationResponse> {
    await this.prisma.organizationLogo.deleteMany({ where: { organizationId } })
    return this.get(organizationId)
  }

  // --- Rekening bank

  async addBankAccount(organizationId: string, input: CreateBankAccountInput): Promise<BankAccountResponse> {
    const account = await this.prisma.organizationBankAccount.create({
      data: { organizationId, ...input },
    })
    return toBankAccountResponse(account)
  }

  async updateBankAccount(
    organizationId: string,
    id: string,
    input: UpdateBankAccountInput,
  ): Promise<BankAccountResponse> {
    await this.findBankAccount(organizationId, id)
    const account = await this.prisma.organizationBankAccount.update({
      where: { id },
      data: {
        ...(input.bankName !== undefined ? { bankName: input.bankName } : {}),
        ...(input.accountNumber !== undefined ? { accountNumber: input.accountNumber } : {}),
        ...(input.accountHolder !== undefined ? { accountHolder: input.accountHolder } : {}),
      },
    })
    return toBankAccountResponse(account)
  }

  /** Rekening tidak direferensikan data lain, jadi aman dihapus permanen. */
  async removeBankAccount(organizationId: string, id: string): Promise<void> {
    await this.findBankAccount(organizationId, id)
    await this.prisma.organizationBankAccount.delete({ where: { id } })
  }

  private async findBankAccount(organizationId: string, id: string) {
    const account = await this.prisma.organizationBankAccount.findFirst({
      where: { id, organizationId },
    })
    if (!account) throw new AppException('RESOURCE_NOT_FOUND')
    return account
  }
}
