import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  BankAccountResponse,
  CreateBankAccountInput,
  OrganizationResponse,
  UpdateBankAccountInput,
  UpdateOrganizationInput,
} from '@laundry/shared'
import { api } from '@/lib/api'
import { useAuthStore } from '@/store/auth'

const KEY = ['organization'] as const

export function useOrganization() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => api.get<OrganizationResponse>('/organization'),
    staleTime: 5 * 60_000,
  })
}

/**
 * Logo sebagai data URI. Kunci query memuat logoUpdatedAt, sehingga logo yang diganti
 * otomatis diambil ulang, sedangkan logo yang sama tetap dari cache.
 */
export function useOrganizationLogo(logoUpdatedAt: string | null | undefined) {
  return useQuery({
    queryKey: [...KEY, 'logo', logoUpdatedAt],
    queryFn: () => api.getDataUri('/organization/logo'),
    enabled: Boolean(logoUpdatedAt),
    staleTime: Infinity,
  })
}

export function useUpdateOrganization() {
  const queryClient = useQueryClient()
  const setOrganizationName = useAuthStore((state) => state.setOrganizationName)
  return useMutation({
    mutationFn: (input: UpdateOrganizationInput) => api.patch<OrganizationResponse>('/organization', input),
    onSuccess: (org) => {
      queryClient.setQueryData(KEY, org)
      setOrganizationName(org.name)
    },
  })
}

export function useUploadLogo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (form: FormData) => api.upload<OrganizationResponse>('/organization/logo', form),
    onSuccess: (org) => queryClient.setQueryData(KEY, org),
  })
}

export function useRemoveLogo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api.delete<OrganizationResponse>('/organization/logo'),
    onSuccess: (org) => queryClient.setQueryData(KEY, org),
  })
}

export function useSaveBankAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: CreateBankAccountInput & { id?: string }) =>
      id
        ? api.patch<BankAccountResponse>(`/organization/bank-accounts/${id}`, input satisfies UpdateBankAccountInput)
        : api.post<BankAccountResponse>('/organization/bank-accounts', input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: KEY, exact: true }),
  })
}

export function useDeleteBankAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete(`/organization/bank-accounts/${id}`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: KEY, exact: true }),
  })
}
