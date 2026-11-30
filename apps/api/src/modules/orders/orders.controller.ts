import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import {
  Role,
  createOrderSchema,
  queryOrderDailyCountsSchema,
  queryOrdersSchema,
  recordPaymentSchema,
  setItemLaborSchema,
  updateOrderStatusSchema,
  type CreateOrderInput,
  type QueryOrderDailyCountsInput,
  type QueryOrdersInput,
  type RecordPaymentInput,
  type SetItemLaborInput,
  type UpdateOrderStatusInput,
} from '@laundry/shared'
import { CurrentUser, type AuthUser } from '../../common/decorators/current-user.decorator'
import { Roles } from '../../common/decorators/roles.decorator'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe'
import { OrdersService } from './orders.service'

@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @ApiOperation({ summary: 'Buat pesanan baru' })
  create(
    @Body(new ZodValidationPipe(createOrderSchema)) body: CreateOrderInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.create(body, user)
  }

  @Get()
  @ApiOperation({ summary: 'Daftar pesanan dengan filter status, tanggal, dan pencarian' })
  findAll(
    @Query(new ZodValidationPipe(queryOrdersSchema)) query: QueryOrdersInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.findAll(user.organizationId, query)
  }

  // Harus dideklarasikan sebelum ':id', kalau tidak 'daily-counts' tertangkap sebagai id.
  @Get('daily-counts')
  @ApiOperation({ summary: 'Jumlah pesanan per tanggal masuk, untuk tampilan kalender' })
  dailyCounts(
    @Query(new ZodValidationPipe(queryOrderDailyCountsSchema)) query: QueryOrderDailyCountsInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.dailyCounts(user.organizationId, query)
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detail pesanan + riwayat status + transisi yang diizinkan' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.ordersService.findOne(id, user)
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Ubah status pesanan' })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateOrderStatusSchema)) body: UpdateOrderStatusInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.updateStatus(id, body, user)
  }

  @Patch(':id/payment')
  @ApiOperation({ summary: 'Catat pembayaran' })
  recordPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(recordPaymentSchema)) body: RecordPaymentInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.recordPayment(id, body, user)
  }

  @Patch(':id/items/:itemId/labor')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Atur biaya karyawan & karyawan yang mengerjakan item (OWNER)' })
  setItemLabor(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body(new ZodValidationPipe(setItemLaborSchema)) body: SetItemLaborInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.setItemLabor(id, itemId, body, user)
  }
}
