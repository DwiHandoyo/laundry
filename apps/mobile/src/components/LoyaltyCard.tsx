import { StyleSheet, View } from 'react-native'
import { Card, Icon, Text, useTheme } from 'react-native-paper'
import type { LoyaltyStatus } from '@laundry/shared'
import { successColor } from '@/theme'
import { formatRupiah } from '@/lib/format'
import { id } from '@/lib/i18n'

/** Kartu stempel: lingkaran terisi = pasang yang sudah selesai menuju hadiah berikutnya. */
export function LoyaltyCard({ loyalty, compact = false }: { loyalty: LoyaltyStatus; compact?: boolean }) {
  const theme = useTheme()
  const size = compact ? 22 : 28

  return (
    <Card mode="outlined">
      <Card.Content style={styles.content}>
        <Text variant="titleSmall">{id.loyalty.title}</Text>
        <View style={styles.stamps}>
          {Array.from({ length: loyalty.target }, (_, index) => {
            const filled = index < loyalty.stamps
            return (
              <View
                key={index}
                style={[
                  styles.stamp,
                  { width: size, height: size, borderRadius: size / 2, borderColor: theme.colors.primary },
                  filled && { backgroundColor: theme.colors.primary },
                ]}
              >
                {filled && <Icon source="check" size={size - 8} color={theme.colors.onPrimary} />}
              </View>
            )
          })}
        </View>
        <Text variant="bodySmall">{id.loyalty.progress(loyalty.stamps, loyalty.target)}</Text>
        {loyalty.rewardsAvailable > 0 && (
          <View style={styles.reward}>
            <Icon source="gift-outline" size={18} color={successColor} />
            <Text variant="bodyMedium" style={{ color: successColor }}>
              {id.loyalty.available(loyalty.rewardsAvailable)}
            </Text>
          </View>
        )}
        {!compact && (
          <Text variant="bodySmall" style={styles.muted}>
            {id.loyalty.rule(loyalty.target, loyalty.freeServiceName, formatRupiah(loyalty.voucherValue))}
          </Text>
        )}
      </Card.Content>
    </Card>
  )
}

const styles = StyleSheet.create({
  content: { gap: 8 },
  stamps: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stamp: { borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  reward: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  muted: { color: '#666' },
})
