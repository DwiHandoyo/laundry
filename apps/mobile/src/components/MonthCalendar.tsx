import { Pressable, StyleSheet, View } from 'react-native'
import { ActivityIndicator, IconButton, Text, useTheme } from 'react-native-paper'
import { id } from '@/lib/i18n'

export type YearMonth = { year: number; month: number }

const pad = (n: number) => String(n).padStart(2, '0')
export const isoDate = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`
export const daysInMonth = ({ year, month }: YearMonth) => new Date(Date.UTC(year, month, 0)).getUTCDate()
export const shiftMonth = ({ year, month }: YearMonth, delta: number): YearMonth => {
  const index = year * 12 + (month - 1) + delta
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}
/** "2026-10-05" → { year: 2026, month: 10 } */
export const monthOf = (date: string): YearMonth => ({ year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) })

/** Rentang inklusif satu bulan penuh: { from: "2026-11-01", to: "2026-11-30" }. */
export const monthRange = (ym: YearMonth) => ({
  from: isoDate(ym.year, ym.month, 1),
  to: isoDate(ym.year, ym.month, daysInMonth(ym)),
})

export function monthTitle({ year, month }: YearMonth): string {
  // Tanggal 15 UTC aman dari pergeseran zona waktu ke bulan lain.
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, month - 1, 15)),
  )
}

type Props = {
  month: YearMonth
  /** Jumlah pesanan per tanggal "YYYY-MM-DD". */
  counts: Map<string, number>
  loading?: boolean
  selected: string
  today: string
  onSelect: (date: string) => void
  onChangeMonth: (month: YearMonth) => void
}

/** Kalender satu bulan, minggu dimulai hari Senin, dengan jumlah pesanan di setiap tanggal. */
export function MonthCalendar({ month, counts, loading, selected, today, onSelect, onChangeMonth }: Props) {
  const theme = useTheme()
  const total = daysInMonth(month)
  // getUTCDay: 0 = Minggu. Geser supaya Senin = 0.
  const leading = (new Date(Date.UTC(month.year, month.month - 1, 1)).getUTCDay() + 6) % 7
  const cells: Array<number | null> = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: total }, (_, i) => i + 1),
  ]
  while (cells.length % 7 !== 0) cells.push(null)

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <IconButton icon="chevron-left" accessibilityLabel={id.order.prevMonth} onPress={() => onChangeMonth(shiftMonth(month, -1))} />
        <View style={styles.titleRow}>
          <Text variant="titleMedium">{monthTitle(month)}</Text>
          {loading && <ActivityIndicator size={14} />}
        </View>
        <IconButton icon="chevron-right" accessibilityLabel={id.order.nextMonth} onPress={() => onChangeMonth(shiftMonth(month, 1))} />
      </View>

      <View style={styles.row}>
        {id.order.weekdays.map((label) => (
          <Text key={label} variant="labelSmall" style={styles.weekday}>{label}</Text>
        ))}
      </View>

      {Array.from({ length: cells.length / 7 }, (_, week) => (
        <View key={week} style={styles.row}>
          {cells.slice(week * 7, week * 7 + 7).map((day, index) => {
            if (day === null) return <View key={`empty-${index}`} style={styles.cell} />
            const date = isoDate(month.year, month.month, day)
            const count = counts.get(date) ?? 0
            const isSelected = date === selected
            const isToday = date === today
            return (
              <Pressable
                key={date}
                style={[
                  styles.cell,
                  isToday && { borderColor: theme.colors.primary, borderWidth: 1 },
                  isSelected && { backgroundColor: theme.colors.primary },
                ]}
                onPress={() => onSelect(date)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
              >
                <Text style={isSelected ? { color: theme.colors.onPrimary } : undefined}>{day}</Text>
                {count > 0 ? (
                  <View style={[styles.badge, { backgroundColor: isSelected ? theme.colors.onPrimary : theme.colors.primaryContainer }]}>
                    <Text variant="labelSmall" style={{ color: isSelected ? theme.colors.primary : theme.colors.onPrimaryContainer }}>
                      {count}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.badgePlaceholder} />
                )}
              </Pressable>
            )
          })}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { paddingBottom: 8 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', color: '#666', paddingVertical: 4 },
  cell: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 8, margin: 2, gap: 2 },
  badge: { minWidth: 18, paddingHorizontal: 4, borderRadius: 9, alignItems: 'center' },
  badgePlaceholder: { height: 16 },
})
