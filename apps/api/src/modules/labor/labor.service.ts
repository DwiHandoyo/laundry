import { Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import type { LaborRateResponse } from '@laundry/shared'
import { AppException } from '../../common/exceptions/app.exception'
import { PrismaService } from '../../prisma/prisma.service'

@Injectable()
export class LaborService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(organizationId: string): Promise<{ data: LaborRateResponse[] }> {
    const rates = await this.prisma.laborRate.findMany({
      where: { organizationId },
      orderBy: { amount: 'asc' },
      select: { id: true, amount: true },
    })
    return { data: rates }
  }

  async create(organizationId: string, amount: number): Promise<LaborRateResponse> {
    try {
      return await this.prisma.laborRate.create({
        data: { organizationId, amount },
        select: { id: true, amount: true },
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppException('LABOR_RATE_TAKEN', { amount })
      }
      throw error
    }
  }

  /** Item pesanan menyimpan nominalnya sendiri, jadi menghapus pilihan aman untuk data lama. */
  async remove(organizationId: string, id: string): Promise<void> {
    const { count } = await this.prisma.laborRate.deleteMany({ where: { id, organizationId } })
    if (count === 0) throw new AppException('RESOURCE_NOT_FOUND')
  }
}
