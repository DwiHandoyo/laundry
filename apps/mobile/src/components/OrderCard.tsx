import { StyleSheet, View } from 'react-native'
import { Card, Chip, Text } from 'react-native-paper'
import { useRouter } from 'expo-router'
import type { OrderSummaryResponse } from '@laundry/shared'
import { formatJam, formatRupiah, formatTanggal, isOverdue } from '@/lib/format'
import { id, paymentStatusLabel } from '@/lib/i18n'
import { dangerColor } from '@/theme'
import { StatusChip } from './StatusChip'

type Props = {
  order: OrderSummaryResponse
  /** 'time' dipakai di daftar yang sudah dikelompokkan per hari. */
  receivedAs?: 'date' | 'time'
}

export function OrderCard({ order, receivedAs = 'date' }: Props) {
  const router = useRouter()
  const overdue = isOverdue(order.status, order.estimatedDoneAt)
  const received = receivedAs === 'time' ? formatJam(order.receivedAt) : formatTanggal(order.receivedAt)
  return (
    <Card style={styles.card} onPress={() => router.push(`/orders/${order.id}`)}>
      <Card.Title title={order.orderNumber} subtitle={`${order.customer.name} · ${received}`} />
      <Card.Content style={styles.content}>
        <View style={styles.row}>
          <StatusChip status={order.status} />
          {overdue && (
            <Chip compact style={styles.overdue} textStyle={{ color: dangerColor }}>{id.order.overdue}</Chip>
          )}
        </View>
        <Text variant="bodyMedium">
          {formatRupiah(order.total)} · {paymentStatusLabel(order.paymentStatus)}
        </Text>
        <Text variant="bodySmall" style={styles.muted}>
          {id.order.itemCount(order.itemCount, order.totalQuantity)} · {id.order.estimatedDone} {formatTanggal(order.estimatedDoneAt)}
        </Text>
      </Card.Content>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { marginBottom: 12 },
  content: { gap: 6 },
  row: { flexDirection: 'row', gap: 8 },
  overdue: { backgroundColor: '#FFEBEE', alignSelf: 'flex-start' },
  muted: { color: '#666' },
})
