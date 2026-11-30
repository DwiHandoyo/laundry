import { useMemo, useState } from 'react'
import { FlatList, RefreshControl, ScrollView, SectionList, StyleSheet, View } from 'react-native'
import { ActivityIndicator, Button, Chip, FAB, Searchbar, SegmentedButtons, Text, useTheme } from 'react-native-paper'
import { useRouter } from 'expo-router'
import type { OrderStatus, OrderSummaryResponse } from '@laundry/shared'
import { MonthCalendar, daysInMonth, isoDate, monthOf, type YearMonth } from '@/components/MonthCalendar'
import { OrderCard } from '@/components/OrderCard'
import { QueryState } from '@/components/QueryState'
import { useDebounced } from '@/hooks/useDebounced'
import { useOrderDailyCounts, useOrders } from '@/hooks/useOrders'
import { dayKey, formatTanggalPanjang } from '@/lib/format'
import { id, orderStatusLabel } from '@/lib/i18n'

const TAB_STATUSES: OrderStatus[] = ['RECEIVED', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED']

type ViewMode = 'list' | 'calendar'
type DaySection = { key: string; title: string; data: OrderSummaryResponse[] }

/** Kelompokkan per hari masuk (WIB). Data dari API sudah urut receivedAt terbaru dulu. */
function groupByDay(orders: OrderSummaryResponse[]): DaySection[] {
  const sections: DaySection[] = []
  for (const order of orders) {
    const key = dayKey(order.receivedAt)
    const current = sections[sections.length - 1]
    if (current?.key === key) current.data.push(order)
    else sections.push({ key, title: formatTanggalPanjang(order.receivedAt), data: [order] })
  }
  return sections
}

const todayKey = () => dayKey(new Date().toISOString())

export default function OrdersScreen() {
  const router = useRouter()
  const theme = useTheme()
  const [mode, setMode] = useState<ViewMode>('list')
  const [status, setStatus] = useState<OrderStatus | undefined>()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounced(search.trim()) || undefined

  // --- Mode daftar
  const orders = useOrders({ status, search: debouncedSearch }, mode === 'list')
  const items = useMemo(() => orders.data?.pages.flatMap((page) => page.data) ?? [], [orders.data])
  const sections = useMemo(() => groupByDay(items), [items])

  // --- Mode kalender
  const today = todayKey()
  const [month, setMonth] = useState<YearMonth>(() => monthOf(today))
  const [selectedDay, setSelectedDay] = useState(today)
  const counts = useOrderDailyCounts(
    {
      from: isoDate(month.year, month.month, 1),
      to: isoDate(month.year, month.month, daysInMonth(month)),
      status,
      search: debouncedSearch,
    },
    mode === 'calendar',
  )
  const countMap = useMemo(() => new Map((counts.data?.data ?? []).map((row) => [row.date, row.count])), [counts.data])
  const dayOrders = useOrders({ status, search: debouncedSearch, from: selectedDay, to: selectedDay }, mode === 'calendar')
  const dayItems = useMemo(() => dayOrders.data?.pages.flatMap((page) => page.data) ?? [], [dayOrders.data])

  const changeMonth = (next: YearMonth) => {
    setMonth(next)
    // Pilih hari ini kalau ada di bulan itu, kalau tidak tanggal 1.
    const current = monthOf(today)
    setSelectedDay(next.year === current.year && next.month === current.month ? today : isoDate(next.year, next.month, 1))
  }

  const goToToday = () => {
    setMonth(monthOf(today))
    setSelectedDay(today)
  }

  const calendarHeader = (
    <View>
      <MonthCalendar
        month={month}
        counts={countMap}
        loading={counts.isFetching}
        selected={selectedDay}
        today={today}
        onSelect={setSelectedDay}
        onChangeMonth={changeMonth}
      />
      {counts.isError && (
        <View style={styles.inlineError}>
          <Text>{id.common.loadError}</Text>
          <Button onPress={() => counts.refetch()}>{id.common.retry}</Button>
        </View>
      )}
      <View style={styles.dayHeader}>
        <Text variant="titleSmall" style={styles.dayTitle}>{formatTanggalPanjang(`${selectedDay}T12:00:00+07:00`)}</Text>
        {selectedDay !== today && <Button compact onPress={goToToday}>{id.order.goToToday}</Button>}
      </View>
    </View>
  )

  return (
    <View style={styles.screen}>
      <Searchbar placeholder={id.order.searchPlaceholder} value={search} onChangeText={setSearch} style={styles.search} />
      <SegmentedButtons
        style={styles.mode}
        value={mode}
        onValueChange={(value) => setMode(value as ViewMode)}
        buttons={[
          { value: 'list', label: id.order.viewList, icon: 'format-list-bulleted' },
          { value: 'calendar', label: id.order.viewCalendar, icon: 'calendar-month-outline' },
        ]}
      />
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          <Chip selected={status === undefined} onPress={() => setStatus(undefined)}>{id.common.all}</Chip>
          {TAB_STATUSES.map((value) => (
            <Chip key={value} selected={status === value} onPress={() => setStatus(value)}>{orderStatusLabel(value)}</Chip>
          ))}
        </ScrollView>
      </View>

      {mode === 'list' ? (
        <QueryState
          isLoading={orders.isLoading}
          isError={orders.isError}
          onRetry={() => orders.refetch()}
          isEmpty={items.length === 0}
          emptyText={id.order.emptyList}
        >
          <SectionList
            contentContainerStyle={styles.list}
            sections={sections}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => <OrderCard order={item} receivedAs="time" />}
            renderSectionHeader={({ section }) => (
              <Text variant="titleSmall" style={[styles.sectionHeader, { backgroundColor: theme.colors.background }]}>
                {section.title}
              </Text>
            )}
            stickySectionHeadersEnabled
            refreshControl={
              <RefreshControl refreshing={orders.isRefetching && !orders.isFetchingNextPage} onRefresh={() => void orders.refetch()} />
            }
            onEndReached={() => {
              if (orders.hasNextPage && !orders.isFetchingNextPage) void orders.fetchNextPage()
            }}
            onEndReachedThreshold={0.4}
            ListFooterComponent={orders.isFetchingNextPage ? <ActivityIndicator style={styles.footer} /> : undefined}
          />
        </QueryState>
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={dayItems}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <OrderCard order={item} receivedAs="time" />}
          ListHeaderComponent={calendarHeader}
          ListEmptyComponent={
            <View style={styles.dayState}>
              <QueryState
                isLoading={dayOrders.isLoading}
                isError={dayOrders.isError}
                onRetry={() => dayOrders.refetch()}
                isEmpty
                emptyText={id.order.emptyDay}
              />
            </View>
          }
          refreshControl={
            <RefreshControl
              refreshing={(dayOrders.isRefetching && !dayOrders.isFetchingNextPage) || (counts.isRefetching && !counts.isPlaceholderData)}
              onRefresh={() => {
                void counts.refetch()
                void dayOrders.refetch()
              }}
            />
          }
          onEndReached={() => {
            if (dayOrders.hasNextPage && !dayOrders.isFetchingNextPage) void dayOrders.fetchNextPage()
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={dayOrders.isFetchingNextPage ? <ActivityIndicator style={styles.footer} /> : undefined}
        />
      )}
      <FAB icon="plus" style={styles.fab} onPress={() => router.push('/orders/new')} />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  search: { margin: 16, marginBottom: 8 },
  mode: { marginHorizontal: 16, marginBottom: 8 },
  tabs: { paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  list: { paddingHorizontal: 16, paddingBottom: 96 },
  sectionHeader: { paddingTop: 12, paddingBottom: 8, color: '#444' },
  dayHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  dayTitle: { color: '#444' },
  dayState: { minHeight: 120 },
  inlineError: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  footer: { padding: 8 },
  fab: { position: 'absolute', right: 16, bottom: 16 },
})
