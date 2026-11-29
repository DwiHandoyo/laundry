import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Prisma } from '@prisma/client'
import {
  Role,
  type CreateExpenseInput,
  type ExpenseListResponse,
  type ExpenseResponse,
  type QueryExpensesInput,
  type UpdateExpenseInput,
} from '@laundry/shared'
import type { AuthUser } from '../../common/decorators/current-user.decorator'
import { AppException } from '../../common/exceptions/app.exception'
import { zonedDateString } from '../../common/utils/date'
import { PrismaService } from '../../prisma/prisma.service'

const EXPENSE_INCLUDE = { createdBy: { select: { id: true, name: true } } } as const
type ExpenseWithCreator = Prisma.ExpenseGetPayload<{ include: typeof EXPENSE_INCLUDE }>

/** Kolom DATE dibaca Prisma sebagai tengah malam UTC — ambil bagian tanggalnya saja. */
const toDateOnly = (value: string) => new Date(`${value}T00:00:00.000Z`)
const fromDateOnly = (value: Date) => value.toISOString().slice(0, 10)

function toExpenseResponse(expense: ExpenseWithCreator): ExpenseResponse {
  return {
    id: expense.id,
    category: expense.category,
    amount: expense.amount,
    spentOn: fromDateOnly(expense.spentOn),
    description: expense.description,
    createdBy: expense.createdBy,
    createdAt: expense.createdAt.toISOString(),
  }
}

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /** Staff hanya melihat catatannya sendiri; pemilik melihat semua pengeluaran organisasi. */
  async findAll(currentUser: AuthUser, query: QueryExpensesInput): Promise<ExpenseListResponse> {
    const where: Prisma.ExpenseWhereInput = { organizationId: currentUser.organizationId }
    if (currentUser.role !== Role.OWNER) where.createdById = currentUser.id
    if (query.category) where.category = query.category
    if (query.from || query.to) {
      where.spentOn = {
        ...(query.from ? { gte: toDateOnly(query.from) } : {}),
        ...(query.to ? { lte: toDateOnly(query.to) } : {}),
      }
    }

    const [rows, total, sum] = await Promise.all([
      this.prisma.expense.findMany({
        where,
        orderBy: [{ spentOn: 'desc' }, { createdAt: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: EXPENSE_INCLUDE,
      }),
      this.prisma.expense.count({ where }),
      this.prisma.expense.aggregate({ where, _sum: { amount: true } }),
    ])

    return {
      data: rows.map(toExpenseResponse),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
      totalAmount: sum._sum.amount ?? 0,
    }
  }

  async create(currentUser: AuthUser, dto: CreateExpenseInput): Promise<ExpenseResponse> {
    this.assertNotFuture(dto.spentOn)
    const expense = await this.prisma.expense.create({
      data: {
        organizationId: currentUser.organizationId,
        category: dto.category,
        amount: dto.amount,
        spentOn: toDateOnly(dto.spentOn),
        description: dto.description ?? null,
        createdById: currentUser.id,
      },
      include: EXPENSE_INCLUDE,
    })
    return toExpenseResponse(expense)
  }

  async update(organizationId: string, id: string, dto: UpdateExpenseInput): Promise<ExpenseResponse> {
    await this.findOwned(organizationId, id)
    if (dto.spentOn) this.assertNotFuture(dto.spentOn)
    const expense = await this.prisma.expense.update({
      where: { id },
      data: {
        category: dto.category,
        amount: dto.amount,
        spentOn: dto.spentOn ? toDateOnly(dto.spentOn) : undefined,
        // undefined = tidak diubah, null/"" = dikosongkan.
        description: dto.description === undefined ? undefined : dto.description || null,
      },
      include: EXPENSE_INCLUDE,
    })
    return toExpenseResponse(expense)
  }

  async remove(organizationId: string, id: string): Promise<void> {
    await this.findOwned(organizationId, id)
    await this.prisma.expense.delete({ where: { id } })
  }

  /** Pengeluaran organisasi lain dijawab 404, sama seperti data yang memang tidak ada. */
  private async findOwned(organizationId: string, id: string) {
    const expense = await this.prisma.expense.findFirst({ where: { id, organizationId } })
    if (!expense) throw new AppException('RESOURCE_NOT_FOUND')
    return expense
  }

  private assertNotFuture(spentOn: string) {
    const today = zonedDateString(new Date(), this.config.getOrThrow<string>('APP_TIMEZONE'))
    if (spentOn > today) {
      throw new AppException('VALIDATION_FAILED', {
        fields: { spentOn: 'Tanggal pengeluaran tidak boleh di masa depan' },
      })
    }
  }
}
