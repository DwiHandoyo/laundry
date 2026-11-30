import { Controller, Get, Query, Res, StreamableFile } from '@nestjs/common'
import type { Response } from 'express'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import {
  Role,
  dailySummaryQuerySchema,
  profitReportQuerySchema,
  type DailySummaryQueryInput,
  type ProfitReportQueryInput,
} from '@laundry/shared'
import { CurrentUser, type AuthUser } from '../../common/decorators/current-user.decorator'
import { Roles } from '../../common/decorators/roles.decorator'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe'
import { CashbookService } from './cashbook.service'
import { ReportsService } from './reports.service'

@ApiTags('reports')
@ApiBearerAuth()
@Roles(Role.OWNER)
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly cashbookService: CashbookService,
  ) {}

  @Get('daily-summary')
  @ApiOperation({ summary: 'Rekap harian (OWNER). Batas hari mengikuti Asia/Jakarta.' })
  dailySummary(
    @Query(new ZodValidationPipe(dailySummaryQuerySchema)) query: DailySummaryQueryInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reportsService.dailySummary(user.organizationId, query.date)
  }

  @Get('profit')
  @ApiOperation({ summary: 'Laba bersih: uang masuk − pengeluaran untuk rentang tanggal (OWNER)' })
  profit(
    @Query(new ZodValidationPipe(profitReportQuerySchema)) query: ProfitReportQueryInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reportsService.profit(user.organizationId, query.from, query.to)
  }

  @Get('cashbook')
  @ApiOperation({ summary: 'Buku kas: semua uang masuk & keluar per baris (OWNER)' })
  cashbook(
    @Query(new ZodValidationPipe(profitReportQuerySchema)) query: ProfitReportQueryInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.cashbookService.cashbook(user.organizationId, query.from, query.to)
  }

  @Get('cashbook.xlsx')
  @ApiOperation({ summary: 'Buku kas dalam format Excel (OWNER)' })
  async cashbookExcel(
    @Query(new ZodValidationPipe(profitReportQuerySchema)) query: ProfitReportQueryInput,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const buffer = await this.cashbookService.workbook(user.organizationId, query.from, query.to)
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${cashbookFileName(query.from, query.to)}"`,
    })
    return new StreamableFile(buffer)
  }
}

export const cashbookFileName = (from: string, to: string) => `Buku-Kas_${from}_${to}.xlsx`
