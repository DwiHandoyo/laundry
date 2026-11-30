import { Module } from '@nestjs/common'
import { CashbookService } from './cashbook.service'
import { ReportsController } from './reports.controller'
import { ReportsService } from './reports.service'

@Module({
  controllers: [ReportsController],
  providers: [ReportsService, CashbookService],
})
export class ReportsModule {}
