import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger'
import type { Response } from 'express'
import {
  Role,
  createBankAccountSchema,
  updateBankAccountSchema,
  updateOrganizationSchema,
  type CreateBankAccountInput,
  type UpdateBankAccountInput,
  type UpdateOrganizationInput,
} from '@laundry/shared'
import { CurrentUser, type AuthUser } from '../../common/decorators/current-user.decorator'
import { Roles } from '../../common/decorators/roles.decorator'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe'
import { OrganizationService } from './organization.service'

/** Batas di lapisan multer, di atas batas logo 512 KB, supaya file raksasa tidak ditampung di memori. */
const UPLOAD_HARD_LIMIT_BYTES = 2 * 1024 * 1024

@ApiTags('organization')
@ApiBearerAuth()
@Controller('organization')
export class OrganizationController {
  constructor(private readonly organizationService: OrganizationService) {}

  @Get()
  @ApiOperation({ summary: 'Profil organisasi pengguna (semua peran)' })
  get(@CurrentUser() user: AuthUser) {
    return this.organizationService.get(user.organizationId)
  }

  @Patch()
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Ubah nama, alamat, atau telepon organisasi (OWNER)' })
  update(
    @Body(new ZodValidationPipe(updateOrganizationSchema)) body: UpdateOrganizationInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.organizationService.update(user.organizationId, body)
  }

  @Get('logo')
  @ApiOperation({ summary: 'Gambar logo organisasi (semua peran)' })
  async getLogo(@CurrentUser() user: AuthUser, @Res() res: Response) {
    const logo = await this.organizationService.getLogo(user.organizationId)
    res
      .setHeader('Content-Type', logo.mimeType)
      .setHeader('Cache-Control', 'private, max-age=86400')
      .setHeader('Last-Modified', logo.updatedAt.toUTCString())
      .send(logo.data)
  }

  @Put('logo')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Unggah atau ganti logo — PNG/JPEG/WebP, maks 512 KB (OWNER)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: UPLOAD_HARD_LIMIT_BYTES, files: 1 } }))
  setLogo(@UploadedFile() file: { buffer: Buffer } | undefined, @CurrentUser() user: AuthUser) {
    return this.organizationService.setLogo(user.organizationId, file?.buffer)
  }

  @Delete('logo')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Hapus logo (OWNER)' })
  removeLogo(@CurrentUser() user: AuthUser) {
    return this.organizationService.removeLogo(user.organizationId)
  }

  @Post('bank-accounts')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Tambah rekening bank (OWNER)' })
  addBankAccount(
    @Body(new ZodValidationPipe(createBankAccountSchema)) body: CreateBankAccountInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.organizationService.addBankAccount(user.organizationId, body)
  }

  @Patch('bank-accounts/:id')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Ubah rekening bank (OWNER)' })
  updateBankAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateBankAccountSchema)) body: UpdateBankAccountInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.organizationService.updateBankAccount(user.organizationId, id, body)
  }

  @Delete('bank-accounts/:id')
  @Roles(Role.OWNER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Hapus rekening bank (OWNER)' })
  removeBankAccount(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.organizationService.removeBankAccount(user.organizationId, id)
  }
}
