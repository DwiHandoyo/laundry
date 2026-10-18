import { ServiceCategory, ServiceUnit } from '@laundry/shared'

/**
 * Layanan awal untuk organisasi baru (dipakai seed dan pendaftaran mandiri),
 * supaya pesanan pertama bisa langsung dibuat. Owner bebas mengubah atau menonaktifkannya.
 */
export const DEFAULT_SERVICES = [
  {
    code: 'SHOE_WASH_REGULAR',
    name: 'Cuci Sepatu Reguler',
    category: ServiceCategory.SHOE_LAUNDRY,
    unit: ServiceUnit.PAIR,
    price: 35_000,
    estimatedDays: 3,
    description: 'Cuci menyeluruh bagian luar dan sol',
  },
  {
    code: 'SHOE_WASH_EXPRESS',
    name: 'Cuci Sepatu Express',
    category: ServiceCategory.SHOE_LAUNDRY,
    unit: ServiceUnit.PAIR,
    price: 60_000,
    estimatedDays: 1,
    description: 'Selesai dalam satu hari',
  },
  {
    code: 'SHOE_WASH_DEEP',
    name: 'Deep Clean',
    category: ServiceCategory.SHOE_LAUNDRY,
    unit: ServiceUnit.PAIR,
    price: 75_000,
    estimatedDays: 4,
    description: 'Pembersihan menyeluruh termasuk bagian dalam',
  },
  {
    code: 'REPAINT_FULL',
    name: 'Repaint Full',
    category: ServiceCategory.REPAINT,
    unit: ServiceUnit.PAIR,
    price: 150_000,
    estimatedDays: 7,
    description: 'Pengecatan ulang seluruh permukaan',
  },
  {
    code: 'REPAINT_PARTIAL',
    name: 'Repaint Sebagian',
    category: ServiceCategory.REPAINT,
    unit: ServiceUnit.PAIR,
    price: 90_000,
    estimatedDays: 5,
    description: 'Pengecatan ulang pada bagian tertentu',
  },
  {
    code: 'REGLUE_SOLE',
    name: 'Reglue Sol',
    category: ServiceCategory.REGLUE,
    unit: ServiceUnit.PAIR,
    price: 50_000,
    estimatedDays: 3,
    description: 'Perekatan ulang sol yang lepas',
  },
] as const
