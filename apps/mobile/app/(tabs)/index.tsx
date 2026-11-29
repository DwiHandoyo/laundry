import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Button, Card, Text } from 'react-native-paper'
import { Link, useRouter } from 'expo-router'
import { ORDER_STATUS_VALUES } from '@laundry/shared'
import { monthOf, monthRange } from '@/components/MonthCalendar'
import { OrderCard } from '@/components/OrderCard'
import { QueryState } from '@/components/QueryState'
import { useProfitReport } from '@/hooks/useExpenses'
import { useDailySummary, useOrders } from '@/hooks/useOrders'
import { formatRupiah, todayKey } from '@/lib/format'
import { id, orderStatusLabel } from '@/lib/i18n'
import { useAuthStore } from '@/store/auth'
import { dangerColor, successColor } from '@/theme'

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={styles.metric}>
      <Text variant="titleMedium">{value}</Text>
      <Text variant="bodySmall" style={styles.muted}>{label}</Text>
    </View>
  )
}

export default function HomeScreen() {
  const router = useRouter()
  const user = useAuthStore((state) => state.user)
  const isOwner = user?.role === 'OWNER'
  const summary = useDailySummary(isOwner)
  const profit = useProfitReport(monthRange(monthOf(todayKey())), isOwner)
  const ready = useOrders({ status: 'READY', sort: 'estimatedDoneAt:asc' })
  const readyOrders = (ready.data?.pages[0]?.data ?? []).slice(0, 5)
  const refreshing = ready.isRefetching || summary.isRefetching || profit.isRefetching

  const refresh = () => {
    void ready.refetch()
    if (isOwner) {
      void summary.refetch()
      void profit.refetch()
    }
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <Text variant="labelLarge" style={styles.muted}>{user?.organization.name}</Text>
      <Text variant="headlineSmall">{id.home.greeting(user?.name ?? '')}</Text>
      <Text variant="bodyMedium" style={styles.muted}>{id.home.subtitle}</Text>

      <Button mode="contained" icon="plus" onPress={() => router.push('/orders/new')}>{id.order.create}</Button>
      <Button mode="outlined" icon="cash-minus" onPress={() => router.push('/expenses')}>{id.home.addExpense}</Button>

      {isOwner && profit.data && (
        <Card onPress={() => router.push('/profit')}>
          <Card.Content style={styles.profitRow}>
            <View>
              <Text variant="bodySmall" style={styles.muted}>{id.home.profitThisMonth}</Text>
              <Text variant="titleLarge" style={{ color: profit.data.net < 0 ? dangerColor : successColor }}>
                {formatRupiah(profit.data.net)}
              </Text>
            </View>
            <Text style={styles.link}>{id.home.seeProfit} ›</Text>
          </Card.Content>
        </Card>
      )}

      {isOwner && (
        <Card>
          <Card.Title title={id.home.today} />
          <Card.Content style={styles.gap}>
            <QueryState isLoading={summary.isLoading} isError={summary.isError} onRetry={() => summary.refetch()}>
              {summary.data && (
                <>
                  <View style={styles.metrics}>
                    <Metric label={id.home.newOrders} value={summary.data.newOrders} />
                    <Metric label={id.home.completedOrders} value={summary.data.completedOrders} />
                  </View>
                  <View style={styles.metrics}>
                    <Metric label={id.home.billed} value={formatRupiah(summary.data.revenue.billed)} />
                    <Metric label={id.home.collected} value={formatRupiah(summary.data.revenue.collected)} />
                    <Metric label={id.home.outstanding} value={formatRupiah(summary.data.revenue.outstanding)} />
                  </View>
                  <Text variant="titleSmall">{id.home.onShelf}</Text>
                  <View style={styles.metrics}>
                    {ORDER_STATUS_VALUES.filter((status) => status !== 'CANCELLED').map((status) => (
                      <Metric key={status} label={orderStatusLabel(status)} value={summary.data.ordersByStatus[status] ?? 0} />
                    ))}
                  </View>
                  {summary.data.topServices.length > 0 && (
                    <>
                      <Text variant="titleSmall">{id.home.topServices}</Text>
                      {summary.data.topServices.map((service) => (
                        <Text key={service.serviceId} variant="bodyMedium">
                          {service.serviceName} · {id.home.soldCount(service.quantity)} · {formatRupiah(service.revenue)}
                        </Text>
                      ))}
                    </>
                  )}
                </>
              )}
            </QueryState>
          </Card.Content>
        </Card>
      )}

      <View style={styles.sectionHeader}>
        <Text variant="titleMedium">{id.home.readyOrders}</Text>
        <Link href="/orders"><Text style={styles.link}>{id.home.seeAll}</Text></Link>
      </View>
      {ready.isLoading || ready.isError || readyOrders.length === 0 ? (
        <View style={styles.stateBox}>
          <QueryState
            isLoading={ready.isLoading}
            isError={ready.isError}
            onRetry={() => ready.refetch()}
            isEmpty={readyOrders.length === 0}
            emptyText={id.home.readyOrdersEmpty}
          />
        </View>
      ) : (
        readyOrders.map((order) => <OrderCard key={order.id} order={order} />)
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16 },
  muted: { color: '#666' },
  gap: { gap: 12 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 20 },
  metric: { minWidth: 80 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { color: '#1565C0' },
  profitRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stateBox: { minHeight: 80 },
})
