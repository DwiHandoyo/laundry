import type { PropsWithChildren } from 'react'
import { StyleSheet, View } from 'react-native'
import { ActivityIndicator, Button, Text } from 'react-native-paper'
import { id } from '@/lib/i18n'

type Props = PropsWithChildren<{
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  isEmpty?: boolean
  emptyText?: string
}>

/** Empat keadaan layar data: memuat, error, kosong, berhasil. */
export function QueryState({ isLoading, isError, onRetry, isEmpty, emptyText, children }: Props) {
  if (isLoading) {
    return <View style={styles.center}><ActivityIndicator /></View>
  }
  if (isError) {
    return (
      <View style={styles.center}>
        <Text>{id.common.loadError}</Text>
        <Button onPress={onRetry}>{id.common.retry}</Button>
      </View>
    )
  }
  if (isEmpty) {
    return <View style={styles.center}><Text style={styles.empty}>{emptyText}</Text></View>
  }
  return <>{children}</>
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8, padding: 24 },
  empty: { color: '#666', textAlign: 'center' },
})
