import { useState } from 'react'
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native'
import { ActivityIndicator, FAB, List, Searchbar, TextInput } from 'react-native-paper'
import { useRouter } from 'expo-router'
import { FormModal } from '@/components/FormModal'
import { QueryState } from '@/components/QueryState'
import { useCreateCustomer, useCustomers } from '@/hooks/useCustomers'
import { useDebounced } from '@/hooks/useDebounced'
import { ApiError, errorMessage } from '@/lib/api'
import { formatTanggal } from '@/lib/format'
import { id } from '@/lib/i18n'

export default function CustomersScreen() {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounced(search.trim())
  const customers = useCustomers(debouncedSearch)
  const createCustomer = useCreateCustomer()
  const items = customers.data?.pages.flatMap((page) => page.data) ?? []

  const [formOpen, setFormOpen] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  const openForm = () => {
    setName('')
    setPhone('')
    setNotes('')
    setError('')
    setFormOpen(true)
  }

  const submit = async () => {
    setError('')
    try {
      const created = await createCustomer.mutateAsync({ name: name.trim(), phone: phone.trim(), notes: notes.trim() || null })
      setFormOpen(false)
      router.push(`/customers/${created.id}`)
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'CUSTOMER_PHONE_TAKEN' && typeof cause.details?.customerId === 'string') {
        setFormOpen(false)
        router.push(`/customers/${cause.details.customerId}`)
        return
      }
      setError(errorMessage(cause, id.common.saveError))
    }
  }

  return (
    <View style={styles.screen}>
      <Searchbar placeholder={id.customers.searchPlaceholder} value={search} onChangeText={setSearch} style={styles.search} />
      <QueryState
        isLoading={customers.isLoading}
        isError={customers.isError}
        onRetry={() => customers.refetch()}
        isEmpty={items.length === 0}
        emptyText={id.customers.empty}
      >
        <FlatList
          contentContainerStyle={styles.list}
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <List.Item
              title={item.name}
              description={`${item.phone}${item.orderCount !== undefined ? ` · ${id.customers.orderCount(item.orderCount)}` : ''}${
                item.lastOrderAt ? ` · ${formatTanggal(item.lastOrderAt)}` : ''
              }`}
              left={(props) => <List.Icon {...props} icon="account-outline" />}
              onPress={() => router.push(`/customers/${item.id}`)}
            />
          )}
          refreshControl={
            <RefreshControl refreshing={customers.isRefetching && !customers.isFetchingNextPage} onRefresh={() => void customers.refetch()} />
          }
          onEndReached={() => {
            if (customers.hasNextPage && !customers.isFetchingNextPage) void customers.fetchNextPage()
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={customers.isFetchingNextPage ? <ActivityIndicator style={styles.footer} /> : undefined}
        />
      </QueryState>
      <FAB icon="plus" style={styles.fab} onPress={openForm} />

      <FormModal
        visible={formOpen}
        title={id.customers.add}
        onDismiss={() => setFormOpen(false)}
        onSubmit={submit}
        submitting={createCustomer.isPending}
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
  search: { margin: 16, marginBottom: 8 },
  list: { paddingBottom: 96 },
  footer: { padding: 8 },
  fab: { position: 'absolute', right: 16, bottom: 16 },
})
