import { useState } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { Button, FAB, IconButton, List, Snackbar, Text, TextInput } from 'react-native-paper'
import { Redirect } from 'expo-router'
import { FormModal } from '@/components/FormModal'
import { QueryState } from '@/components/QueryState'
import { ScreenHeader } from '@/components/ScreenHeader'
import { useCreateLaborRate, useDeleteLaborRate, useLaborRates } from '@/hooks/useLabor'
import { errorMessage } from '@/lib/api'
import { formatRupiah, parseAmount } from '@/lib/format'
import { id } from '@/lib/i18n'
import { useAuthStore } from '@/store/auth'
import { dangerColor } from '@/theme'

export default function LaborRatesScreen() {
  const isOwner = useAuthStore((state) => state.user?.role === 'OWNER')
  const rates = useLaborRates(isOwner)
  const createRate = useCreateLaborRate()
  const deleteRate = useDeleteLaborRate()
  const items = rates.data?.data ?? []

  const [formOpen, setFormOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [armedDelete, setArmedDelete] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  if (!isOwner) return <Redirect href="/(tabs)" />

  const submit = async () => {
    setError('')
    try {
      await createRate.mutateAsync(parseAmount(amount))
      setFormOpen(false)
    } catch (cause) {
      setError(errorMessage(cause, id.common.saveError))
    }
  }

  // Hapus perlu dua ketukan, sama seperti rekening bank.
  const remove = async (rateId: string) => {
    if (armedDelete !== rateId) {
      setArmedDelete(rateId)
      setMessage(id.labor.confirmDelete)
      return
    }
    setArmedDelete(null)
    try {
      await deleteRate.mutateAsync(rateId)
    } catch (cause) {
      setMessage(errorMessage(cause, id.common.saveError))
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader title={id.labor.title} />
      <Text variant="bodySmall" style={styles.hint}>{id.labor.hint}</Text>
      <QueryState
        isLoading={rates.isLoading}
        isError={rates.isError}
        onRetry={() => rates.refetch()}
        isEmpty={items.length === 0}
        emptyText={id.labor.empty}
      >
        <FlatList
          contentContainerStyle={styles.list}
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <List.Item
              title={formatRupiah(item.amount)}
              left={(props) => <List.Icon {...props} icon="account-hard-hat-outline" />}
              right={() => (
                <IconButton
                  icon={armedDelete === item.id ? 'delete' : 'delete-outline'}
                  iconColor={dangerColor}
                  disabled={deleteRate.isPending}
                  onPress={() => remove(item.id)}
                />
              )}
            />
          )}
        />
      </QueryState>
      <FAB
        icon="plus"
        label={id.labor.add}
        style={styles.fab}
        onPress={() => {
          setAmount('')
          setError('')
          setFormOpen(true)
        }}
      />

      <FormModal
        visible={formOpen}
        title={id.labor.add}
        onDismiss={() => setFormOpen(false)}
        onSubmit={submit}
        submitting={createRate.isPending}
        submitDisabled={parseAmount(amount) < 1}
        error={error}
      >
        <TextInput label={id.labor.amount} value={amount} onChangeText={setAmount} keyboardType="number-pad" autoFocus />
        {parseAmount(amount) > 0 && <Text style={styles.muted}>{formatRupiah(parseAmount(amount))}</Text>}
        <View style={styles.quick}>
          {[17_500, 20_000, 25_000].map((value) => (
            <Button key={value} compact mode="outlined" onPress={() => setAmount(String(value))}>
              {formatRupiah(value)}
            </Button>
          ))}
        </View>
      </FormModal>

      <Snackbar visible={message !== ''} onDismiss={() => setMessage('')} duration={2500}>{message}</Snackbar>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hint: { color: '#666', paddingHorizontal: 16, paddingBottom: 8 },
  muted: { color: '#666' },
  list: { paddingBottom: 96 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fab: { position: 'absolute', right: 16, bottom: 16 },
})
