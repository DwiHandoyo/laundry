import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import {
  Role,
  createUserSchema,
  updateUserSchema,
  type CreateUserInput,
  type UpdateUserInput,
} from '@laundry/shared'
import { CurrentUser, type AuthUser } from '../../common/decorators/current-user.decorator'
import { Roles } from '../../common/decorators/roles.decorator'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe'
import { UsersService } from './users.service'

@ApiTags('users')
@ApiBearerAuth()
@Roles(Role.OWNER)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar akun di organisasi (OWNER)' })
  findAll(@CurrentUser() user: AuthUser) {
    return this.usersService.findAll(user.organizationId)
  }

  @Post()
  @ApiOperation({ summary: 'Tambah akun di organisasi (OWNER)' })
  create(
    @Body(new ZodValidationPipe(createUserSchema)) body: CreateUserInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.create(user.organizationId, body)
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Ubah akun, termasuk menjadikan OWNER (OWNER)' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateUserSchema)) body: UpdateUserInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.update(user.organizationId, id, body)
  }
}
