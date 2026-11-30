import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  CashbookResponse,
  CreateExpenseInput,
  ExpenseListResponse,
  ExpenseResponse,
  ProfitReportResponse,
  UpdateExpenseInput,
} from '@laundry/shared'
import { api, qs } from '@/lib/api'

/** Satu bulan jarang lebih dari 100 catatan; cukup satu halaman untuk layar per bulan. */
const MONTH_LIMIT = 100

export function useExpenses(range: { from: string; to: string }) {
  return useQuery({
    queryKey: ['expenses', 'list', range],
    queryFn: () => api.get<ExpenseListResponse>(`/expenses${qs({ ...range, limit: MONTH_LIMIT })}`),
    placeholderData: keepPreviousData,
  })
}

function useInvalidateMoney() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['expenses'] })
    void queryClient.invalidateQueries({ queryKey: ['reports'] })
  }
}

export function useCreateExpense() {
  const invalidate = useInvalidateMoney()
  return useMutation({
    mutationFn: (input: CreateExpenseInput) => api.post<ExpenseResponse>('/expenses', input),
    onSuccess: invalidate,
  })
}

export function useUpdateExpense() {
  const invalidate = useInvalidateMoney()
  return useMutation({
    mutationFn: ({ id, ...input }: UpdateExpenseInput & { id: string }) =>
      api.patch<ExpenseResponse>(`/expenses/${id}`, input),
    onSuccess: invalidate,
  })
}

export function useDeleteExpense() {
  const invalidate = useInvalidateMoney()
  return useMutation({
    mutationFn: (id: string) => api.delete(`/expenses/${id}`),
    onSuccess: invalidate,
  })
}

export function useCashbook(range: { from: string; to: string }, enabled = true) {
  return useQuery({
    queryKey: ['reports', 'cashbook', range],
    queryFn: () => api.get<CashbookResponse>(`/reports/cashbook${qs(range)}`),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useProfitReport(range: { from: string; to: string }, enabled = true) {
  return useQuery({
    queryKey: ['reports', 'profit', range],
    queryFn: () => api.get<ProfitReportResponse>(`/reports/profit${qs(range)}`),
    placeholderData: keepPreviousData,
    enabled,
  })
}
