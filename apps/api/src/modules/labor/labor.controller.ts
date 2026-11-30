import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import { Role, createLaborRateSchema, type CreateLaborRateInput } from '@laundry/shared'
import { CurrentUser, type AuthUser } from '../../common/decorators/current-user.decorator'
import { Roles } from '../../common/decorators/roles.decorator'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe'
import { LaborService } from './labor.service'

/** Biaya karyawan hanya untuk pemilik — staff tidak melihat nominalnya sama sekali. */
@ApiTags('labor-rates')
@ApiBearerAuth()
@Roles(Role.OWNER)
@Controller('labor-rates')
export class LaborController {
  constructor(private readonly laborService: LaborService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar pilihan biaya karyawan per sepatu (OWNER)' })
  findAll(@CurrentUser() user: AuthUser) {
    return this.laborService.findAll(user.organizationId)
  }

  @Post()
  @ApiOperation({ summary: 'Tambah pilihan biaya karyawan (OWNER)' })
  create(
    @Body(new ZodValidationPipe(createLaborRateSchema)) body: CreateLaborRateInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.laborService.create(user.organizationId, body.amount)
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Hapus pilihan biaya karyawan (OWNER)' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.laborService.remove(user.organizationId, id)
  }
}
