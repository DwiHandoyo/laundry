import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Button, Card, Text, TextInput } from 'react-native-paper'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { CardLinkSection } from '@/components/CardLinkSection'
import { FormModal } from '@/components/FormModal'
import { LoyaltyCard } from '@/components/LoyaltyCard'
import { OrderCard } from '@/components/OrderCard'
import { QueryState } from '@/components/QueryState'
import { ScreenHeader } from '@/components/ScreenHeader'
import { useCustomer, useUpdateCustomer } from '@/hooks/useCustomers'
import { errorMessage } from '@/lib/api'
import { formatTanggal } from '@/lib/format'
import { id } from '@/lib/i18n'

export default function CustomerDetailScreen() {
  const router = useRouter()
  const { id: customerId } = useLocalSearchParams<{ id: string }>()
  const customer = useCustomer(customerId)
  const update = useUpdateCustomer(customerId)
  const data = customer.data

  const [formOpen, setFormOpen] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  const openForm = () => {
    if (!data) return
    setName(data.name)
    setPhone(data.phone)
    setNotes(data.notes ?? '')
    setError('')
    setFormOpen(true)
  }

  const submit = async () => {
    setError('')
    try {
      await update.mutateAsync({ name: name.trim(), phone: phone.trim(), notes: notes.trim() || null })
      setFormOpen(false)
    } catch (cause) {
      setError(errorMessage(cause, id.common.saveError))
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader title={data?.name ?? id.customers.detail} />
      <QueryState isLoading={customer.isLoading} isError={customer.isError} onRetry={() => customer.refetch()}>
        {data && (
          <ScrollView
            contentContainerStyle={styles.container}
            refreshControl={<RefreshControl refreshing={customer.isRefetching} onRefresh={() => void customer.refetch()} />}
          >
            <Card>
              <Card.Content style={styles.gap}>
                <Text variant="titleMedium">{data.name}</Text>
                <Text>{data.phone}</Text>
                {data.orderCount !== undefined && <Text style={styles.muted}>{id.customers.orderCount(data.orderCount)}</Text>}
                {data.lastOrderAt ? (
                  <Text style={styles.muted}>{id.customers.lastOrder}: {formatTanggal(data.lastOrderAt)}</Text>
                ) : null}
                {data.notes ? <Text>{data.notes}</Text> : null}
                <Button mode="outlined" icon="pencil-outline" onPress={openForm}>{id.common.edit}</Button>
              </Card.Content>
            </Card>

            {data.loyalty && <LoyaltyCard loyalty={data.loyalty} />}
            {data.cardCode && (
              <CardLinkSection customerId={data.id} customerName={data.name} phone={data.phone} cardCode={data.cardCode} />
            )}

            <Text variant="titleMedium">{id.customers.recentOrders}</Text>
            {(data.recentOrders ?? []).length === 0 && <Text style={styles.muted}>{id.customers.noOrders}</Text>}
            {(data.recentOrders ?? []).map((order) => <OrderCard key={order.id} order={order} />)}
            <Button mode="contained" icon="plus" onPress={() => router.push('/orders/new')}>{id.order.create}</Button>
          </ScrollView>
        )}
      </QueryState>

      <FormModal
        visible={formOpen}
        title={id.customers.edit}
        onDismiss={() => setFormOpen(false)}
        onSubmit={submit}
        submitting={update.isPending}
        submitDisabled={name.trim() === '' || phone.trim() === ''}
        error={error}
      >
        <TextInput label={id.customers.name} value={name} onChangeText={setName} />
        <TextInput label={id.customers.phone} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <TextInput label={`${id.customers.notes} (${id.common.optional})`} value={notes} onChangeText={setNotes} multiline />
      </FormModal>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: { padding: 16, gap: 12 },
  gap: { gap: 8 },
  muted: { color: '#666' },
})
