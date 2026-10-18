import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common'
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
import { CustomersService } from './customers.service'

@ApiTags('customers')
@ApiBearerAuth()
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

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
