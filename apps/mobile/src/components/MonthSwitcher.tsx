import { StyleSheet, View } from 'react-native'
import { ActivityIndicator, IconButton, Text } from 'react-native-paper'
import { id } from '@/lib/i18n'
import { monthTitle, shiftMonth, type YearMonth } from './MonthCalendar'

type Props = {
  month: YearMonth
  onChange: (month: YearMonth) => void
  loading?: boolean
  /** Bulan terakhir yang boleh dipilih (biasanya bulan ini). */
  max?: YearMonth
}

const index = ({ year, month }: YearMonth) => year * 12 + month

/** Navigasi ‹ November 2026 › untuk layar yang datanya per bulan. */
export function MonthSwitcher({ month, onChange, loading, max }: Props) {
  const atMax = max !== undefined && index(month) >= index(max)
  return (
    <View style={styles.row}>
      <IconButton icon="chevron-left" accessibilityLabel={id.order.prevMonth} onPress={() => onChange(shiftMonth(month, -1))} />
      <View style={styles.title}>
        <Text variant="titleMedium">{monthTitle(month)}</Text>
        {loading && <ActivityIndicator size={14} />}
      </View>
      <IconButton
        icon="chevron-right"
        accessibilityLabel={id.order.nextMonth}
        disabled={atMax}
        onPress={() => onChange(shiftMonth(month, 1))}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flexDirection: 'row', alignItems: 'center', gap: 8 },
})
