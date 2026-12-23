import type { LoyaltyStatus } from '../loyalty'
import type {
  ExpenseCategory,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Role,
  ServiceCategory,
  ServiceUnit,
} from '../enums'

export interface UserResponse {
  id: string
  name: string
  email: string
  phone: string | null
  role: Role
  isActive: boolean
}

export interface OrganizationSummary {
  id: string
  name: string
}

export interface AuthResponse {
  accessToken: string
  refreshToken: string
  expiresIn: number
  user: Pick<UserResponse, 'id' | 'name' | 'email' | 'role'> & { organization: OrganizationSummary }
}

/** GET /auth/me */
export interface MeResponse extends UserResponse {
  organization: OrganizationSummary
}

export interface BankAccountResponse {
  id: string
  bankName: string
  accountNumber: string
  accountHolder: string
}

export interface OrganizationResponse {
  id: string
  name: string
  address: string | null
  phone: string | null
  /** null bila belum ada logo. Berubah setiap logo diganti — dipakai client untuk membuang cache gambar. */
  logoUpdatedAt: string | null
  bankAccounts: BankAccountResponse[]
}

export interface ServiceResponse {
  id: string
  code: string
  name: string
  category: ServiceCategory
  unit: ServiceUnit
  price: number
  estimatedDays: number
  description: string | null
  isActive: boolean
}

export interface CustomerResponse {
  id: string
  name: string
  phone: string
  notes: string | null
  orderCount?: number
  lastOrderAt?: string | null
  createdAt: string
}

export interface OrderItemResponse {
  id: string
  serviceId: string
  serviceName: string
  serviceUnit: ServiceUnit
  unitPrice: number
  quantity: number
  /** Pasang gratis dari kartu stempel; subtotal = unitPrice × (quantity − freeQuantity). */
  freeQuantity: number
  subtotal: number
  notes: string | null
  /** Hanya dikirim ke OWNER. Biaya karyawan per satuan; total = laborCost × quantity. */
  laborCost?: number | null
  worker?: { id: string; name: string } | null
}

/** Pilihan dropdown biaya karyawan per sepatu, diatur pemilik. */
export interface LaborRateResponse {
  id: string
  amount: number
}

export interface OrderStatusHistoryResponse {
  id: string
  fromStatus: OrderStatus | null
  toStatus: OrderStatus
  note: string | null
  changedBy: { id: string; name: string }
  createdAt: string
}

export interface OrderSummaryResponse {
  id: string
  orderNumber: string
  status: OrderStatus
  paymentStatus: PaymentStatus
  customer: { id: string; name: string; phone: string }
  itemCount: number
  totalQuantity: number
  total: number
  receivedAt: string
  estimatedDoneAt: string
}

export interface OrderResponse {
  id: string
  orderNumber: string
  status: OrderStatus
  paymentStatus: PaymentStatus
  paymentMethod: PaymentMethod | null
  customer: { id: string; name: string; phone: string }
  items: OrderItemResponse[]
  subtotal: number
  discount: number
  /** Voucher kartu stempel: jumlah voucher dan potongan rupiahnya. total = subtotal − discount − voucherDiscount. */
  voucherCount: number
  voucherDiscount: number
  total: number
  paidAmount: number
  notes: string | null
  receivedAt: string
  estimatedDoneAt: string
  completedAt: string | null
  cancelledAt: string | null
  cancelReason: string | null
  createdBy: { id: string; name: string }
  createdAt: string
  statusHistory?: OrderStatusHistoryResponse[]
  allowedTransitions?: OrderStatus[]
  /** Hanya di GET /orders/:id: status kartu stempel pelanggan saat ini (untuk invoice). */
  loyalty?: LoyaltyStatus | null
  /** Hanya di GET /orders/:id: kode halaman publik /kartu/:kode milik pelanggan (dicetak di invoice). */
  customerCardCode?: string
}

/** Jumlah pesanan per tanggal masuk (zona waktu aplikasi). Tanggal tanpa pesanan tidak dikirim. */
export interface OrderDailyCountsResponse {
  data: Array<{ date: string; count: number }>
}

export interface PaymentResponse {
  id: string
  total: number
  paidAmount: number
  paymentStatus: PaymentStatus
  paymentMethod: PaymentMethod | null
}

export interface DailySummaryResponse {
  date: string
  ordersByStatus: Record<OrderStatus, number>
  newOrders: number
  completedOrders: number
  revenue: {
    billed: number
    collected: number
    outstanding: number
  }
  topServices: Array<{
    serviceId: string
    serviceName: string
    quantity: number
    revenue: number
  }>
}

export interface ExpenseResponse {
  id: string
  category: ExpenseCategory
  amount: number
  /** "YYYY-MM-DD" — tanggal kalender, tanpa jam. */
  spentOn: string
  description: string | null
  createdBy: { id: string; name: string }
  createdAt: string
}

/** GET /expenses — `totalAmount` adalah jumlah seluruh hasil filter, bukan hanya halaman ini. */
export interface ExpenseListResponse extends Paginated<ExpenseResponse> {
  totalAmount: number
}

export interface ProfitTotals {
  /** Uang yang benar-benar diterima (riwayat pembayaran), di luar pesanan yang dibatalkan. */
  income: number
  /** Pengeluaran operasional yang dicatat (tabel Expense). */
  expense: number
  /** Biaya karyawan per sepatu dari pesanan yang SELESAI di periode ini. */
  labor: number
  /** income − expense − labor */
  net: number
}

/**
 * GET /reports/profit — laba bersih berbasis kas untuk rentang [from, to] (inklusif, WIB).
 * `series` per hari bila rentang ≤ 62 hari, selain itu per bulan ("YYYY-MM").
 */
export interface ProfitReportResponse extends ProfitTotals {
  from: string
  to: string
  /** Laba bersih ÷ pemasukan × 100, dibulatkan 1 desimal. null bila pemasukan 0. */
  marginPercent: number | null
  incomeByMethod: Record<PaymentMethod, number>
  /** Hanya kategori yang ada pengeluarannya, terbesar lebih dulu. */
  expenseByCategory: Array<{ category: ExpenseCategory; amount: number }>
  /** Rekap upah per karyawan (worker null = biaya terisi tanpa nama karyawan), terbesar lebih dulu. */
  laborByWorker: Array<{ worker: { id: string; name: string } | null; pairs: number; amount: number }>
  /** Item dari pesanan selesai di periode ini yang biaya karyawannya belum diisi. */
  laborMissingItems: number
  granularity: 'day' | 'month'
  series: Array<{ period: string; income: number; expense: number; labor: number }>
  /** Periode dengan panjang sama tepat sebelum `from`, untuk perbandingan. */
  previous: ProfitTotals & { from: string; to: string }
}

/**
 * Satu baris buku kas. Sumbernya:
 * - PAYMENT: pembayaran pesanan (masuk), tanggal = paidAt
 * - EXPENSE: pengeluaran yang dicatat (keluar), tanggal = spentOn
 * - LABOR: upah karyawan item pesanan yang selesai (keluar), tanggal = completedAt
 */
export interface CashbookEntry {
  id: string
  /** "YYYY-MM-DD" menurut WIB. */
  date: string
  direction: 'IN' | 'OUT'
  source: 'PAYMENT' | 'EXPENSE' | 'LABOR'
  /** Diisi untuk EXPENSE. */
  category: ExpenseCategory | null
  /** Diisi untuk PAYMENT. */
  method: PaymentMethod | null
  description: string
  order: { id: string; orderNumber: string } | null
  /** Penerima pembayaran / pencatat pengeluaran / karyawan yang dibayar upahnya. */
  person: string | null
  amount: number
}

/** GET /reports/cashbook — urut tanggal naik. Excel: GET /reports/cashbook.xlsx dengan query yang sama. */
export interface CashbookResponse {
  from: string
  to: string
  totalIn: number
  totalOut: number
  net: number
  entries: CashbookEntry[]
}

export interface PaginationMeta {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface Paginated<T> {
  data: T[]
  meta: PaginationMeta
}

export interface ApiErrorResponse {
  statusCode: number
  code: string
  message: string
  details?: Record<string, unknown>
}
