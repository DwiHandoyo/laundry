import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CreateServiceInput, ServiceResponse, UpdateServiceInput } from '@laundry/shared'
import { api } from '@/lib/api'

export function useServices(isActive = true) {
  return useQuery({
    queryKey: ['services', { isActive }],
    queryFn: () => api.get<{ data: ServiceResponse[] }>(`/services?isActive=${isActive}`),
    staleTime: 5 * 60_000,
  })
}

export function useCreateService() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateServiceInput) => api.post<ServiceResponse>('/services', input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['services'] }),
  })
}

export function useUpdateService() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: UpdateServiceInput & { id: string }) =>
      api.patch<ServiceResponse>(`/services/${id}`, input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['services'] }),
  })
}
