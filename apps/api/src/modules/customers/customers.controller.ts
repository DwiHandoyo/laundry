import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import {
  createCustomerSchema,
  queryCustomersSchema,
  updateCustomerSchema,
  type CreateCustomerInput,
  type QueryCustomersInput,
  type UpdateCustomerInput,
} from '@laundry/shared'
import { CurrentUser, type AuthUser } from '../../common/decorators/current-user.decorator'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe'
import { LoyaltyService } from '../loyalty/loyalty.service'
import { CustomersService } from './customers.service'

@ApiTags('customers')
@ApiBearerAuth()
@Controller('customers')
export class CustomersController {
  constructor(
    private readonly customersService: CustomersService,
    private readonly loyalty: LoyaltyService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Daftar pelanggan, cari lewat nama atau nomor HP' })
  findAll(
    @Query(new ZodValidationPipe(queryCustomersSchema)) query: QueryCustomersInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.customersService.findAll(user.organizationId, query)
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detail pelanggan + 5 pesanan terakhir' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.customersService.findOne(user.organizationId, id)
  }

  @Post(':id/card-code')
  @HttpCode(200)
  @ApiOperation({ summary: 'Ganti kode kartu stempel pelanggan; link lama tidak berlaku lagi' })
  async rotateCardCode(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return { cardCode: await this.loyalty.rotateCardCode(user.organizationId, id) }
  }

  @Post()
  @ApiOperation({ summary: 'Tambah pelanggan' })
  create(
    @Body(new ZodValidationPipe(createCustomerSchema)) body: CreateCustomerInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.customersService.create(user.organizationId, body)
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Ubah pelanggan' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCustomerSchema)) body: UpdateCustomerInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.customersService.update(user.organizationId, id, body)
  }
}
