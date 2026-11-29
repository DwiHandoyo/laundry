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
  Query,
} from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import {
  Role,
  createExpenseSchema,
  queryExpensesSchema,
  updateExpenseSchema,
  type CreateExpenseInput,
  type QueryExpensesInput,
  type UpdateExpenseInput,
} from '@laundry/shared'
import { CurrentUser, type AuthUser } from '../../common/decorators/current-user.decorator'
import { Roles } from '../../common/decorators/roles.decorator'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe'
import { ExpensesService } from './expenses.service'

@ApiTags('expenses')
@ApiBearerAuth()
@Controller('expenses')
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar pengeluaran (STAFF hanya melihat catatannya sendiri)' })
  findAll(
    @Query(new ZodValidationPipe(queryExpensesSchema)) query: QueryExpensesInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expensesService.findAll(user, query)
  }

  @Post()
  @ApiOperation({ summary: 'Catat pengeluaran' })
  create(
    @Body(new ZodValidationPipe(createExpenseSchema)) body: CreateExpenseInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expensesService.create(user, body)
  }

  @Patch(':id')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Ubah pengeluaran (OWNER)' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateExpenseSchema)) body: UpdateExpenseInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expensesService.update(user.organizationId, id, body)
  }

  @Delete(':id')
  @Roles(Role.OWNER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Hapus pengeluaran (OWNER)' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.expensesService.remove(user.organizationId, id)
  }
}
