import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  CreateOrderInput,
  DailySummaryResponse,
  OrderDailyCountsResponse,
  OrderResponse,
  OrderStatus,
  OrderSummaryResponse,
  Paginated,
  PaymentMethod,
  PaymentResponse,
} from '@laundry/shared'
import { api, qs } from '@/lib/api'

export type OrderFilters = {
  status?: OrderStatus
  search?: string
  customerId?: string
  /** YYYY-MM-DD, batas hari WIB (inklusif). */
  from?: string
  to?: string
  sort?: 'receivedAt:desc' | 'receivedAt:asc' | 'estimatedDoneAt:asc'
}

const PAGE_SIZE = 20

export function useOrders(filters: OrderFilters = {}, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['orders', 'list', filters],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      api.get<Paginated<OrderSummaryResponse>>(`/orders${qs({ ...filters, page: pageParam, limit: PAGE_SIZE })}`),
    getNextPageParam: (last) => (last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined),
    enabled,
  })
}

export function useOrderDailyCounts(
  filters: { from: string; to: string; status?: OrderStatus; search?: string },
  enabled = true,
) {
  return useQuery({
    queryKey: ['orders', 'daily-counts', filters],
    queryFn: () => api.get<OrderDailyCountsResponse>(`/orders/daily-counts${qs(filters)}`),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useOrder(orderId: string) {
  return useQuery({
    queryKey: ['orders', 'detail', orderId],
    queryFn: () => api.get<OrderResponse>(`/orders/${orderId}`),
    enabled: Boolean(orderId),
  })
}

export function useCreateOrder() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: Omit<CreateOrderInput, 'discount'> & { discount?: number }) =>
      api.post<OrderResponse>('/orders', input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['orders'] })
      void queryClient.invalidateQueries({ queryKey: ['reports'] })
      void queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
  })
}

export function useUpdateOrderStatus(orderId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      status: OrderStatus
      note?: string
      /** Hanya OWNER — ganti karyawan per item bersamaan dengan perubahan status. */
      itemWorkers?: Array<{ itemId: string; workerId: string | null }>
    }) =>
      api.patch<OrderResponse>(`/orders/${orderId}/status`, input),
    onSuccess: (order) => {
      queryClient.setQueryData(['orders', 'detail', orderId], order)
      void queryClient.invalidateQueries({ queryKey: ['orders', 'list'] })
      void queryClient.invalidateQueries({ queryKey: ['reports'] })
      // Selesai/batal mengubah kartu stempel; `loyalty` hanya ada di GET detail, jadi muat ulang.
      void queryClient.invalidateQueries({ queryKey: ['orders', 'detail', orderId] })
      void queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
  })
}

export function useRecordPayment(orderId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { amount: number; method: PaymentMethod }) =>
      api.patch<PaymentResponse>(`/orders/${orderId}/payment`, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['orders'] })
      void queryClient.invalidateQueries({ queryKey: ['reports'] })
    },
  })
}

export function useDailySummary(enabled: boolean) {
  return useQuery({
    queryKey: ['reports', 'daily-summary'],
    queryFn: () => api.get<DailySummaryResponse>('/reports/daily-summary'),
    enabled,
  })
}
