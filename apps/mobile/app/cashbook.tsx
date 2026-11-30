import { useMemo, useState } from 'react'
import { FlatList, Platform, Pressable, RefreshControl, StyleSheet, View } from 'react-native'
import { Button, Card, Divider, Snackbar, Text } from 'react-native-paper'
import { Redirect, useRouter } from 'expo-router'
import type { CashbookEntry } from '@laundry/shared'
import { ChoiceChips } from '@/components/ChoiceChips'
import { monthOf, monthRange, type YearMonth } from '@/components/MonthCalendar'
import { MonthSwitcher } from '@/components/MonthSwitcher'
import { QueryState } from '@/components/QueryState'
import { ScreenHeader } from '@/components/ScreenHeader'
import { useCashbook } from '@/hooks/useExpenses'
import { errorMessage, qs } from '@/lib/api'
import { formatRupiah, todayKey } from '@/lib/format'
import { expenseCategoryLabel, id, paymentMethodLabel } from '@/lib/i18n'
import { SaveCancelledError, downloadAndShare, downloadToDevice } from '@/lib/shareFile'
import { useAuthStore } from '@/store/auth'
import { dangerColor, successColor } from '@/theme'

type Filter = 'ALL' | 'IN' | 'OUT'
type Row = CashbookEntry & { balance: number }

const filterOptions: Array<{ value: Filter; label: string }> = [
  { value: 'ALL', label: id.cashbook.all },
  { value: 'IN', label: id.cashbook.in },
  { value: 'OUT', label: id.cashbook.out },
]

function kindLabel(entry: CashbookEntry): string {
  if (entry.source === 'PAYMENT') return entry.method ? `${id.cashbook.payment} · ${paymentMethodLabel(entry.method)}` : id.cashbook.payment
  if (entry.source === 'LABOR') return id.cashbook.labor
  return entry.category ? expenseCategoryLabel(entry.category) : id.cashbook.expense
}

/** "2026-11-05" → "05/11" — kolom tanggal di HP harus ringkas. */
const shortDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`

export default function CashbookScreen() {
  const router = useRouter()
  const isOwner = useAuthStore((state) => state.user?.role === 'OWNER')
  const today = todayKey()
  const [month, setMonth] = useState<YearMonth>(() => monthOf(today))
  const range = monthRange(month)
  const cashbook = useCashbook(range, isOwner)
  const [filter, setFilter] = useState<Filter>('ALL')
  const [exporting, setExporting] = useState<'download' | 'share' | null>(null)
  const [message, setMessage] = useState('')

  // Saldo berjalan dihitung dari SEMUA baris, lalu baru difilter — supaya saldo tetap benar.
  const rows = useMemo<Row[]>(() => {
    let balance = 0
    const all = (cashbook.data?.entries ?? []).map((entry) => {
      balance += entry.direction === 'IN' ? entry.amount : -entry.amount
      return { ...entry, balance }
    })
    return filter === 'ALL' ? all : all.filter((row) => row.direction === filter)
  }, [cashbook.data, filter])

  if (!isOwner) return <Redirect href="/(tabs)" />

  const excelPath = `/reports/cashbook.xlsx${qs(range)}`
  const excelFile = {
    fileName: `Buku-Kas_${range.from}_${range.to}.xlsx`,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }

  const download = async (chooseFolder = false) => {
    setExporting('download')
    try {
      const folder = await downloadToDevice(excelPath, excelFile, chooseFolder)
      setMessage(id.cashbook.saved(folder))
    } catch (cause) {
      // Batal memilih folder bukan kesalahan — diam saja.
      if (!(cause instanceof SaveCancelledError)) setMessage(errorMessage(cause, id.cashbook.exportFailed))
    } finally {
      setExporting(null)
    }
  }

  const share = async () => {
    setExporting('share')
    try {
      await downloadAndShare(excelPath, {
        ...excelFile,
        uti: 'org.openxmlformats.spreadsheetml.sheet',
        dialogTitle: id.cashbook.exportDialog,
      })
    } catch (cause) {
      setMessage(errorMessage(cause, id.cashbook.exportFailed))
    } finally {
      setExporting(null)
    }
  }

  const data = cashbook.data

  return (
    <View style={styles.screen}>
      <ScreenHeader title={id.cashbook.title} />
      <View style={styles.header}>
        <MonthSwitcher month={month} onChange={setMonth} loading={cashbook.isFetching && !cashbook.isLoading} max={monthOf(today)} />
        {data && (
          <Card mode="contained">
            <Card.Content style={styles.totals}>
              <View>
                <Text variant="bodySmall" style={styles.muted}>{id.cashbook.totalIn}</Text>
                <Text variant="titleSmall" style={{ color: successColor }}>{formatRupiah(data.totalIn)}</Text>
              </View>
              <View>
                <Text variant="bodySmall" style={styles.muted}>{id.cashbook.totalOut}</Text>
                <Text variant="titleSmall" style={{ color: dangerColor }}>{formatRupiah(data.totalOut)}</Text>
              </View>
              <View>
                <Text variant="bodySmall" style={styles.muted}>{id.cashbook.net}</Text>
                <Text variant="titleSmall" style={{ color: data.net < 0 ? dangerColor : successColor }}>{formatRupiah(data.net)}</Text>
              </View>
            </Card.Content>
          </Card>
        )}
        <View style={styles.toolbar}>
          <Button
            mode="contained"
            icon="download"
            style={styles.flex}
            loading={exporting === 'download'}
            disabled={exporting !== null || !data}
            onPress={() => download()}
          >
            {id.cashbook.download}
          </Button>
          <Button
            mode="outlined"
            icon="share-variant"
            style={styles.flex}
            loading={exporting === 'share'}
            disabled={exporting !== null || !data}
            onPress={share}
          >
            {id.cashbook.share}
          </Button>
        </View>
        {Platform.OS !== 'web' && (
          <Button compact mode="text" icon="folder-outline" disabled={exporting !== null || !data} onPress={() => download(true)}>
            {id.cashbook.changeFolder}
          </Button>
        )}
        <ChoiceChips options={filterOptions} value={filter} onChange={setFilter} />
        <View style={styles.tableHead}>
          <Text variant="labelSmall" style={[styles.colDate, styles.muted]}>{id.cashbook.date}</Text>
          <Text variant="labelSmall" style={[styles.colDesc, styles.muted]}>{id.cashbook.description}</Text>
          <Text variant="labelSmall" style={[styles.colAmount, styles.muted]}>{id.cashbook.amount}</Text>
        </View>
        <Divider />
      </View>

      <QueryState
        isLoading={cashbook.isLoading}
        isError={cashbook.isError}
        onRetry={() => cashbook.refetch()}
        isEmpty={rows.length === 0}
        emptyText={id.cashbook.empty}
      >
        <FlatList
          data={rows}
          keyExtractor={(row) => `${row.source}-${row.id}`}
          ItemSeparatorComponent={Divider}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={cashbook.isRefetching} onRefresh={() => void cashbook.refetch()} />}
          renderItem={({ item }) => {
            const isIn = item.direction === 'IN'
            const order = item.order
            return (
              <Pressable
                style={styles.row}
                disabled={!order}
                onPress={order ? () => router.push({ pathname: '/orders/[id]', params: { id: order.id } }) : undefined}
              >
                <Text variant="bodySmall" style={styles.colDate}>{shortDate(item.date)}</Text>
                <View style={styles.colDesc}>
                  <Text variant="bodyMedium" numberOfLines={1}>{kindLabel(item)}</Text>
                  <Text variant="bodySmall" style={styles.muted} numberOfLines={2}>
                    {[order?.orderNumber, item.description, item.person].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <View style={styles.colAmount}>
                  <Text variant="bodyMedium" style={{ color: isIn ? successColor : dangerColor, textAlign: 'right' }}>
                    {isIn ? '+' : '−'}{formatRupiah(item.amount)}
                  </Text>
                  <Text variant="labelSmall" style={[styles.muted, styles.right]}>{id.cashbook.balance(formatRupiah(item.balance))}</Text>
                </View>
              </Pressable>
            )
          }}
        />
      </QueryState>

      <Snackbar visible={message !== ''} onDismiss={() => setMessage('')} duration={3000}>{message}</Snackbar>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: 16, gap: 8 },
  muted: { color: '#666' },
  right: { textAlign: 'right' },
  flex: { flex: 1 },
  totals: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tableHead: { flexDirection: 'row', gap: 8, paddingTop: 4 },
  list: { paddingHorizontal: 16, paddingBottom: 32 },
  row: { flexDirection: 'row', gap: 8, paddingVertical: 10, alignItems: 'flex-start' },
  colDate: { width: 40 },
  colDesc: { flex: 1 },
  colAmount: { width: 118, alignItems: 'flex-end' },
})
