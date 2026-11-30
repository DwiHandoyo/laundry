import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CreateUserInput, UpdateUserInput, UserResponse } from '@laundry/shared'
import { api } from '@/lib/api'

/** Hanya OWNER yang boleh memanggil /users; staff memakai enabled=false. */
export function useUsers(enabled = true) {
  return useQuery({
    queryKey: ['users'],
    queryFn: () => api.get<{ data: UserResponse[] }>('/users'),
    enabled,
  })
}

export function useCreateUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: Omit<CreateUserInput, 'role'> & { role?: CreateUserInput['role'] }) =>
      api.post<UserResponse>('/users', input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['users'] }),
  })
}

export function useUpdateUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: UpdateUserInput & { id: string }) => api.patch<UserResponse>(`/users/${id}`, input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['users'] }),
  })
}
