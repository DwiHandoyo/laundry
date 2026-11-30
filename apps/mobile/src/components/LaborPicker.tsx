import { StyleSheet, View } from 'react-native'
import { Text } from 'react-native-paper'
import type { LaborRateResponse, UserResponse } from '@laundry/shared'
import { ChoiceChips } from '@/components/ChoiceChips'
import { formatRupiah } from '@/lib/format'
import { id } from '@/lib/i18n'

export type LaborValue = { laborCost: number | null; workerId: string | null }

type Props = {
  value: LaborValue
  onChange: (value: LaborValue) => void
  rates: LaborRateResponse[]
  workers: UserResponse[]
  disabled?: boolean
}

const NONE = 'none'

/** Dropdown (chip) biaya karyawan per sepatu + siapa yang mengerjakan. Khusus pemilik. */
export function LaborPicker({ value, onChange, rates, workers, disabled }: Props) {
  const amounts = rates.map((rate) => rate.amount)
  // Nominal lama yang sudah dihapus dari daftar tetap ditampilkan supaya tidak hilang diam-diam.
  if (value.laborCost !== null && !amounts.includes(value.laborCost)) amounts.push(value.laborCost)
  amounts.sort((a, b) => a - b)

  const costOptions = [
    { value: NONE, label: id.labor.none },
    ...amounts.map((amount) => ({ value: String(amount), label: formatRupiah(amount) })),
  ]
  const workerOptions = [
    { value: NONE, label: id.labor.none },
    ...workers
      .filter((worker) => worker.isActive || worker.id === value.workerId)
      .map((worker) => ({ value: worker.id, label: worker.name })),
  ]

  return (
    <View style={styles.container}>
      <Text variant="labelMedium">{id.labor.cost}</Text>
      {rates.length === 0 && value.laborCost === null ? (
        <Text variant="bodySmall" style={styles.muted}>{id.labor.noRates}</Text>
      ) : (
        <ChoiceChips
          options={costOptions}
          value={value.laborCost === null ? NONE : String(value.laborCost)}
          onChange={(next) => onChange({ ...value, laborCost: next === NONE ? null : Number(next) })}
          disabled={disabled}
        />
      )}
      <Text variant="labelMedium">{id.labor.worker}</Text>
      <ChoiceChips
        options={workerOptions}
        value={value.workerId ?? NONE}
        onChange={(next) => onChange({ ...value, workerId: next === NONE ? null : next })}
        disabled={disabled}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { gap: 6 },
  muted: { color: '#666' },
})
