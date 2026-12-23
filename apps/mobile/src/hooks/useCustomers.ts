import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  CreateCustomerInput,
  CustomerResponse,
  LoyaltyStatus,
  OrderSummaryResponse,
  Paginated,
  UpdateCustomerInput,
} from '@laundry/shared'
import { api, qs } from '@/lib/api'

export type CustomerDetail = CustomerResponse & {
  recentOrders?: OrderSummaryResponse[]
  loyalty?: LoyaltyStatus
  cardCode?: string
}

export function useCustomers(search: string) {
  return useInfiniteQuery({
    queryKey: ['customers', 'list', search],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      api.get<Paginated<CustomerResponse>>(`/customers${qs({ search, page: pageParam, limit: 20 })}`),
    getNextPageParam: (last) => (last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined),
  })
}

export function useCustomer(customerId: string) {
  return useQuery({
    queryKey: ['customers', 'detail', customerId],
    queryFn: () => api.get<CustomerDetail>(`/customers/${customerId}`),
    enabled: Boolean(customerId),
  })
}

/** Ganti kode kartu — link lama langsung tidak berlaku. */
export function useRotateCardCode(customerId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api.post<{ cardCode: string }>(`/customers/${customerId}/card-code`, {}),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['customers', 'detail', customerId] })
      void queryClient.invalidateQueries({ queryKey: ['orders', 'detail'] })
    },
  })
}

export function useCreateCustomer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateCustomerInput) => api.post<CustomerResponse>('/customers', input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['customers'] }),
  })
}

export function useUpdateCustomer(customerId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateCustomerInput) => api.patch<CustomerResponse>(`/customers/${customerId}`, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['customers'] })
      void queryClient.invalidateQueries({ queryKey: ['orders'] })
    },
  })
}
