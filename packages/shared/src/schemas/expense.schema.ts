import { z } from 'zod'
import { EXPENSE_CATEGORY_VALUES } from '../enums'

const categoryEnum = z.enum(EXPENSE_CATEGORY_VALUES)

/** Tanggal kalender "YYYY-MM-DD" yang benar-benar ada (menolak mis. 2026-02-30). */
const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD')
  .refine((value) => {
    const [y, m, d] = value.split('-').map(Number)
    const date = new Date(Date.UTC(y, m - 1, d))
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  }, 'Tanggal tidak valid')

const amountField = z
  .number()
  .int('Nominal harus bilangan bulat')
  .min(1, 'Nominal minimal Rp1')
  .max(2_000_000_000)

export const createExpenseSchema = z.object({
  category: categoryEnum,
  amount: amountField,
  /** Tanggal uang dikeluarkan (bukan waktu input). Server menolak tanggal di masa depan. */
  spentOn: calendarDate,
  description: z.string().trim().max(500).nullish(),
})
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>

export const updateExpenseSchema = z.object({
  category: categoryEnum.optional(),
  amount: amountField.optional(),
  spentOn: calendarDate.optional(),
  description: z.string().trim().max(500).nullish(),
})
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>

export const queryExpensesSchema = z
  .object({
    from: calendarDate.optional(),
    to: calendarDate.optional(),
    category: categoryEnum.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .refine((d) => !d.from || !d.to || d.from <= d.to, {
    message: 'from harus sebelum atau sama dengan to',
    path: ['from'],
  })
export type QueryExpensesInput = z.infer<typeof queryExpensesSchema>

/** Rentang dibatasi satu tahun supaya satu laporan tidak memindai data bertahun-tahun. */
export const MAX_PROFIT_RANGE_DAYS = 366

export const profitReportQuerySchema = z
  .object({ from: calendarDate, to: calendarDate })
  .refine((d) => d.from <= d.to, { message: 'from harus sebelum atau sama dengan to', path: ['from'] })
  .refine((d) => (Date.parse(d.to) - Date.parse(d.from)) / 86_400_000 < MAX_PROFIT_RANGE_DAYS, {
    message: `Rentang tanggal maksimal ${MAX_PROFIT_RANGE_DAYS} hari`,
    path: ['to'],
  })
export type ProfitReportQueryInput = z.infer<typeof profitReportQuerySchema>
