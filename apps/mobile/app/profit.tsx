import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Button, Card, Text, useTheme } from 'react-native-paper'
import { Redirect, useRouter } from 'expo-router'
import { PAYMENT_METHOD_VALUES, type ProfitReportResponse } from '@laundry/shared'
import { monthOf, monthRange, type YearMonth } from '@/components/MonthCalendar'
import { MonthSwitcher } from '@/components/MonthSwitcher'
import { QueryState } from '@/components/QueryState'
import { ScreenHeader } from '@/components/ScreenHeader'
import { useProfitReport } from '@/hooks/useExpenses'
import { formatRupiah, todayKey } from '@/lib/format'
import { expenseCategoryLabel, id, paymentMethodLabel } from '@/lib/i18n'
import { useAuthStore } from '@/store/auth'
import { dangerColor, successColor } from '@/theme'

const CHART_HEIGHT = 120
const LABOR_COLOR = '#E65100'

/** Selisih dengan periode sebelumnya. Untuk pengeluaran, naik berarti buruk. */
function Delta({ current, previous, higherIsBetter = true }: { current: number; previous: number; higherIsBetter?: boolean }) {
  const diff = current - previous
  if (diff === 0) return <Text variant="bodySmall" style={styles.muted}>{id.profit.same} {id.profit.vsPrevious(id.profit.previousMonth)}</Text>
  const good = higherIsBetter ? diff > 0 : diff < 0
  const label = diff > 0 ? id.profit.up(formatRupiah(diff)) : id.profit.down(formatRupiah(-diff))
  return (
    <Text variant="bodySmall" style={{ color: good ? successColor : dangerColor }}>
      {label} <Text variant="bodySmall" style={styles.muted}>{id.profit.vsPrevious(id.profit.previousMonth)}</Text>
    </Text>
  )
}

/** Grafik batang uang masuk vs keluar per hari — cukup View, tanpa pustaka grafik. */
function DailyChart({ series }: { series: ProfitReportResponse['series'] }) {
  const theme = useTheme()
  // Batang keluar = pengeluaran + upah, ditumpuk (upah di atas) supaya terbaca sebagai satu total biaya.
  const max = Math.max(1, ...series.map((point) => Math.max(point.income, point.expense + point.labor)))
  const height = (value: number) => (value > 0 ? Math.max(2, (value / max) * CHART_HEIGHT) : 0)
  return (
    <View style={styles.gap}>
      <View style={styles.chart}>
        {series.map((point) => (
          <View key={point.period} style={styles.chartDay}>
            <View style={[styles.bar, { height: height(point.income), backgroundColor: theme.colors.primary }]} />
            <View style={styles.stack}>
              <View style={{ height: height(point.labor), backgroundColor: LABOR_COLOR }} />
              <View style={{ height: height(point.expense), backgroundColor: dangerColor }} />
            </View>
          </View>
        ))}
      </View>
      <View style={styles.chartAxis}>
        {series.map((point, index) => {
          const day = Number(point.period.slice(8, 10))
          // Tanggal 1, 8, 15, 22, 29 saja — label di setiap batang terlalu rapat di layar HP.
          const showLabel = index === 0 || day % 7 === 1
          return (
            <Text key={point.period} variant="labelSmall" style={styles.axisLabel}>
              {showLabel ? day : ''}
            </Text>
          )
        })}
      </View>
      <View style={styles.legend}>
        <View style={[styles.swatch, { backgroundColor: theme.colors.primary }]} />
        <Text variant="bodySmall">{id.profit.legendIncome}</Text>
        <View style={[styles.swatch, { backgroundColor: dangerColor }]} />
        <Text variant="bodySmall">{id.profit.legendExpense}</Text>
        <View style={[styles.swatch, { backgroundColor: LABOR_COLOR }]} />
        <Text variant="bodySmall">{id.profit.legendLabor}</Text>
      </View>
    </View>
  )
}

/** Baris berlabel dengan batang proporsional, untuk rincian kategori dan metode. */
function ShareRow({ label, amount, total, color }: { label: string; amount: number; total: number; color: string }) {
  const percent = total > 0 ? Math.round((amount / total) * 100) : 0
  return (
    <View style={styles.shareRow}>
      <View style={styles.line}>
        <Text variant="bodyMedium">{label}</Text>
        <Text variant="bodyMedium">{formatRupiah(amount)} · {percent}%</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${percent}%`, backgroundColor: color }]} />
      </View>
    </View>
  )
}

export default function ProfitScreen() {
  const theme = useTheme()
  const router = useRouter()
  const isOwner = useAuthStore((state) => state.user?.role === 'OWNER')
  const today = todayKey()
  const [month, setMonth] = useState<YearMonth>(() => monthOf(today))
  const report = useProfitReport(monthRange(month), isOwner)

  if (!isOwner) return <Redirect href="/(tabs)" />

  const data = report.data
  const isLoss = (data?.net ?? 0) < 0

  return (
    <View style={styles.screen}>
      <ScreenHeader title={id.profit.title} />
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={report.isRefetching} onRefresh={() => void report.refetch()} />}
      >
        <MonthSwitcher month={month} onChange={setMonth} loading={report.isFetching && !report.isLoading} max={monthOf(today)} />
        <Button mode="outlined" icon="table" onPress={() => router.push('/cashbook')}>{id.cashbook.open}</Button>
        <QueryState isLoading={report.isLoading} isError={report.isError} onRetry={() => report.refetch()}>
          {data && (
            <>
              <Card>
                <Card.Content style={styles.gap}>
                  <Text variant="labelLarge" style={styles.muted}>{isLoss ? id.profit.loss : id.profit.net}</Text>
                  <Text variant="headlineMedium" style={{ color: isLoss ? dangerColor : successColor }}>
                    {formatRupiah(data.net)}
                  </Text>
                  <Text variant="bodyMedium">
                    {id.profit.margin}: {data.marginPercent === null ? id.profit.marginNone : `${data.marginPercent}%`}
                  </Text>
                  <Delta current={data.net} previous={data.previous.net} />
                </Card.Content>
              </Card>

              <View style={styles.pair}>
                <Card style={styles.flex}>
                  <Card.Content style={styles.gapSmall}>
                    <Text variant="bodySmall" style={styles.muted}>{id.profit.income}</Text>
                    <Text variant="titleMedium">{formatRupiah(data.income)}</Text>
                    <Delta current={data.income} previous={data.previous.income} />
                  </Card.Content>
                </Card>
                <Card style={styles.flex}>
                  <Card.Content style={styles.gapSmall}>
                    <Text variant="bodySmall" style={styles.muted}>{id.profit.expense}</Text>
                    <Text variant="titleMedium">{formatRupiah(data.expense)}</Text>
                    <Delta current={data.expense} previous={data.previous.expense} higherIsBetter={false} />
                  </Card.Content>
                </Card>
              </View>

              <Card>
                <Card.Content style={styles.gapSmall}>
                  <Text variant="bodySmall" style={styles.muted}>{id.profit.labor}</Text>
                  <Text variant="titleMedium">{formatRupiah(data.labor)}</Text>
                  <Delta current={data.labor} previous={data.previous.labor} higherIsBetter={false} />
                </Card.Content>
              </Card>

              {data.laborMissingItems > 0 && (
                <Card mode="contained" style={styles.warningCard}>
                  <Card.Content>
                    <Text variant="bodyMedium" style={styles.warningText}>{id.profit.laborMissing(data.laborMissingItems)}</Text>
                  </Card.Content>
                </Card>
              )}

              {data.granularity === 'day' && (
                <Card>
                  <Card.Title title={id.profit.daily} />
                  <Card.Content>
                    <DailyChart series={data.series} />
                  </Card.Content>
                </Card>
              )}

              <Card>
                <Card.Title title={id.profit.byCategory} />
                <Card.Content style={styles.gap}>
                  {data.expenseByCategory.length === 0 ? (
                    <Text style={styles.muted}>{id.profit.noExpenses}</Text>
                  ) : (
                    data.expenseByCategory.map((row) => (
                      <ShareRow
                        key={row.category}
                        label={expenseCategoryLabel(row.category)}
                        amount={row.amount}
                        total={data.expense}
                        color={dangerColor}
                      />
                    ))
                  )}
                </Card.Content>
              </Card>

              <Card>
                <Card.Title title={id.profit.laborByWorker} />
                <Card.Content style={styles.gap}>
                  {data.laborByWorker.length === 0 ? (
                    <Text style={styles.muted}>{id.profit.noLabor}</Text>
                  ) : (
                    data.laborByWorker.map((row) => (
                      <ShareRow
                        key={row.worker?.id ?? 'unnamed'}
                        label={`${row.worker?.name ?? id.profit.unnamedWorker} · ${id.profit.pairs(row.pairs)}`}
                        amount={row.amount}
                        total={data.labor}
                        color={LABOR_COLOR}
                      />
                    ))
                  )}
                </Card.Content>
              </Card>

              <Card>
                <Card.Title title={id.profit.byMethod} />
                <Card.Content style={styles.gap}>
                  {PAYMENT_METHOD_VALUES.map((method) => (
                    <ShareRow
                      key={method}
                      label={paymentMethodLabel(method)}
                      amount={data.incomeByMethod[method] ?? 0}
                      total={data.income}
                      color={theme.colors.primary}
                    />
                  ))}
                </Card.Content>
              </Card>

              <Text variant="bodySmall" style={styles.muted}>{id.profit.basisNote}</Text>
            </>
          )}
        </QueryState>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: { padding: 16, paddingTop: 0, gap: 12 },
  muted: { color: '#666' },
  gap: { gap: 8 },
  gapSmall: { gap: 4 },
  pair: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1 },
  chart: { height: CHART_HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  chartDay: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 1 },
  bar: { flex: 1, borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  stack: { flex: 1, justifyContent: 'flex-end', borderTopLeftRadius: 2, borderTopRightRadius: 2, overflow: 'hidden' },
  warningCard: { backgroundColor: '#FFF3E0' },
  warningText: { color: '#E65100' },
  chartAxis: { flexDirection: 'row', gap: 2 },
  axisLabel: { flex: 1, textAlign: 'center', color: '#666', fontSize: 9 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  shareRow: { gap: 4 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  track: { height: 6, borderRadius: 3, backgroundColor: '#ECEFF1', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
})
