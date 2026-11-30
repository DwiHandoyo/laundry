import { Chip } from 'react-native-paper'
import type { OrderStatus } from '@laundry/shared'
import { orderStatusLabel } from '@/lib/i18n'
import { statusColors } from '@/theme'

export function StatusChip({ status }: { status: OrderStatus }) {
  const colors = statusColors[status]
  return (
    <Chip compact style={{ backgroundColor: colors.background, alignSelf: 'flex-start' }} textStyle={{ color: colors.text }}>
      {orderStatusLabel(status)}
    </Chip>
  )
}
