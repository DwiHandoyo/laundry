import { z } from 'zod'
import { phoneField } from './customer.schema'

export const updateOrganizationSchema = z.object({
  name: z.string().trim().min(1, 'Nama usaha wajib diisi').max(120).optional(),
  address: z.string().trim().max(300).nullish(),
  phone: phoneField.nullish(),
})
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>

export const createBankAccountSchema = z.object({
  bankName: z.string().trim().min(1, 'Nama bank wajib diisi').max(60),
  accountNumber: z
    .string()
    .trim()
    .min(4, 'Nomor rekening terlalu pendek')
    .max(30)
    .regex(/^[0-9\s-]+$/, 'Nomor rekening hanya boleh angka'),
  accountHolder: z.string().trim().min(1, 'Nama pemilik rekening wajib diisi').max(120),
})
export type CreateBankAccountInput = z.infer<typeof createBankAccountSchema>

export const updateBankAccountSchema = createBankAccountSchema.partial()
export type UpdateBankAccountInput = z.infer<typeof updateBankAccountSchema>

/** Batas logo — disimpan di database, jadi sengaja kecil. */
export const LOGO_MAX_BYTES = 512 * 1024
export const LOGO_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
