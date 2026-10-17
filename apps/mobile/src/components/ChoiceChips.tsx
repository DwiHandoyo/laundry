import { ScrollView, StyleSheet } from 'react-native'
import { Chip } from 'react-native-paper'

type Props<T extends string> = {
  options: ReadonlyArray<{ value: T; label: string }>
  value: T | undefined
  onChange: (value: T) => void
  disabled?: boolean
}

export function ChoiceChips<T extends string>({ options, value, onChange, disabled }: Props<T>) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {options.map((option) => (
        <Chip key={option.value} selected={value === option.value} disabled={disabled} onPress={() => onChange(option.value)}>
          {option.label}
        </Chip>
      ))}
    </ScrollView>
  )
}

const styles = StyleSheet.create({ row: { gap: 8 } })
