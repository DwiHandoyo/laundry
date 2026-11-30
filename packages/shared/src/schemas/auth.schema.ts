import { z } from 'zod'
import { phoneField } from './customer.schema'

export const loginSchema = z.object({
  email: z.email('Format email tidak valid'),
  password: z.string().min(1, 'Password wajib diisi'),
})
export type LoginInput = z.infer<typeof loginSchema>

export const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token wajib diisi'),
})
export type RefreshInput = z.infer<typeof refreshSchema>

/** Pendaftaran mandiri: membuat organisasi baru sekaligus akun OWNER pertamanya. */
export const registerSchema = z.object({
  organizationName: z.string().trim().min(1, 'Nama usaha wajib diisi').max(120),
  name: z.string().trim().min(1, 'Nama wajib diisi').max(120),
  email: z.email('Format email tidak valid'),
  phone: phoneField.nullish(),
  password: z.string().min(8, 'Password minimal 8 karakter').max(128),
})
export type RegisterInput = z.infer<typeof registerSchema>
