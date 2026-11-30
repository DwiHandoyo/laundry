import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { LaborRateResponse, OrderResponse, SetItemLaborInput } from '@laundry/shared'
import { api } from '@/lib/api'

/** Hanya untuk OWNER — endpoint menolak staff. */
export function useLaborRates(enabled = true) {
  return useQuery({
    queryKey: ['labor-rates'],
    queryFn: () => api.get<{ data: LaborRateResponse[] }>('/labor-rates'),
    enabled,
  })
}

export function useCreateLaborRate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (amount: number) => api.post<LaborRateResponse>('/labor-rates', { amount }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['labor-rates'] }),
  })
}

export function useDeleteLaborRate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete(`/labor-rates/${id}`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['labor-rates'] }),
  })
}

export function useSetItemLabor(orderId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ itemId, ...input }: SetItemLaborInput & { itemId: string }) =>
      api.patch<OrderResponse>(`/orders/${orderId}/items/${itemId}/labor`, input),
    onSuccess: (order) => {
      queryClient.setQueryData(['orders', 'detail', orderId], order)
      void queryClient.invalidateQueries({ queryKey: ['reports'] })
    },
  })
}
