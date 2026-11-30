import { useMemo, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { ActivityIndicator, Button, Card, HelperText, IconButton, List, Searchbar, Text, TextInput } from 'react-native-paper'
import { useRouter } from 'expo-router'
import type { CustomerResponse, ServiceResponse } from '@laundry/shared'
import { FormModal } from '@/components/FormModal'
import { LaborPicker, type LaborValue } from '@/components/LaborPicker'
import { ScreenHeader } from '@/components/ScreenHeader'
import { useCustomers } from '@/hooks/useCustomers'
import { useDebounced } from '@/hooks/useDebounced'
import { useLaborRates } from '@/hooks/useLabor'
import { useCreateOrder } from '@/hooks/useOrders'
import { useServices } from '@/hooks/useServices'
import { useUsers } from '@/hooks/useUsers'
import { errorMessage } from '@/lib/api'
import { formatRupiah, parseAmount } from '@/lib/format'
import { id, serviceUnitLabel } from '@/lib/i18n'
import { useAuthStore } from '@/store/auth'

type DraftItem = { service: ServiceResponse; quantity: number } & LaborValue
type CustomerMode = 'search' | 'new'

export default function NewOrderScreen() {
  const router = useRouter()
  const isOwner = useAuthStore((state) => state.user?.role === 'OWNER')
  const services = useServices(true)
  const createOrder = useCreateOrder()
  // Biaya karyawan hanya untuk pemilik; staff tidak memuat datanya sama sekali.
  const laborRates = useLaborRates(isOwner)
  const users = useUsers(isOwner)

  const [mode, setMode] = useState<CustomerMode>('search')
  const [selected, setSelected] = useState<CustomerResponse | null>(null)
  const [customerSearch, setCustomerSearch] = useState('')
  const debouncedSearch = useDebounced(customerSearch.trim())
  const customers = useCustomers(debouncedSearch)
  const customerResults = customers.data?.pages[0]?.data.slice(0, 5) ?? []

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [items, setItems] = useState<DraftItem[]>([])
  const [pickerOpen, setPickerOpen] = useState(false)
  const [discount, setDiscount] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  const subtotal = useMemo(() => items.reduce((sum, item) => sum + item.service.price * item.quantity, 0), [items])
  const discountValue = Math.min(parseAmount(discount), subtotal)
  const total = subtotal - discountValue

  const customerReady = mode === 'search' ? selected !== null : name.trim() !== '' && phone.trim() !== ''
  const canSave = customerReady && items.length > 0 && !createOrder.isPending

  const addService = (service: ServiceResponse) => {
    setItems((current) => {
      const found = current.find((item) => item.service.id === service.id)
      if (found) {
        return current.map((item) => (item.service.id === service.id ? { ...item, quantity: item.quantity + 1 } : item))
      }
      return [...current, { service, quantity: 1, laborCost: null, workerId: null }]
    })
    setPickerOpen(false)
  }

  const changeLabor = (serviceId: string, labor: LaborValue) => {
    setItems((current) => current.map((item) => (item.service.id === serviceId ? { ...item, ...labor } : item)))
  }

  const changeQuantity = (serviceId: string, delta: number) => {
    setItems((current) =>
      current.flatMap((item) => {
        if (item.service.id !== serviceId) return [item]
        const quantity = Math.min(item.quantity + delta, 999)
        return quantity < 1 ? [] : [{ ...item, quantity }]
      }),
    )
  }

  const save = async () => {
    setError('')
    try {
      const order = await createOrder.mutateAsync({
        ...(mode === 'search' && selected
          ? { customerId: selected.id }
          : { customer: { name: name.trim(), phone: phone.trim() } }),
        items: items.map((item) => ({
          serviceId: item.service.id,
          quantity: item.quantity,
          ...(isOwner ? { laborCost: item.laborCost, workerId: item.workerId } : {}),
        })),
        discount: isOwner ? discountValue : 0,
        notes: notes.trim() || null,
      })
      router.replace(`/orders/${order.id}`)
    } catch (cause) {
      setError(errorMessage(cause, id.order.saveError))
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader title={id.order.create} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text variant="titleMedium">{id.order.customer}</Text>
        {mode === 'search' && selected ? (
          <Card>
            <Card.Title title={selected.name} subtitle={selected.phone} right={() => (
              <Button onPress={() => setSelected(null)}>{id.common.change}</Button>
            )} />
          </Card>
        ) : mode === 'search' ? (
          <>
            <Searchbar placeholder={id.order.searchCustomer} value={customerSearch} onChangeText={setCustomerSearch} />
            {customers.isLoading && <ActivityIndicator />}
            {!customers.isLoading && customerResults.length === 0 && debouncedSearch !== '' && (
              <Text style={styles.muted}>{id.order.noCustomerFound}</Text>
            )}
            {customerResults.map((customer) => (
              <List.Item
                key={customer.id}
                title={customer.name}
                description={customer.phone}
                onPress={() => setSelected(customer)}
                left={(props) => <List.Icon {...props} icon="account-outline" />}
              />
            ))}
            <Button icon="account-plus-outline" mode="outlined" onPress={() => setMode('new')}>{id.order.newCustomer}</Button>
          </>
        ) : (
          <>
            <TextInput label={id.order.customerName} value={name} onChangeText={setName} />
            <TextInput label={id.order.customerPhone} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            <Button onPress={() => setMode('search')}>{id.order.useExisting}</Button>
          </>
        )}

        <Text variant="titleMedium">{id.order.services}</Text>
        {items.length === 0 && <Text style={styles.muted}>{id.order.noServices}</Text>}
        {items.map((item) => (
          <Card key={item.service.id}>
            <Card.Content style={styles.itemRow}>
              <View style={styles.itemInfo}>
                <Text variant="titleSmall">{item.service.name}</Text>
                <Text variant="bodySmall" style={styles.muted}>
                  {formatRupiah(item.service.price)} / {serviceUnitLabel(item.service.unit)}
                </Text>
                <Text variant="bodyMedium">{formatRupiah(item.service.price * item.quantity)}</Text>
              </View>
              <View style={styles.stepper}>
                <IconButton icon={item.quantity === 1 ? 'trash-can-outline' : 'minus'} onPress={() => changeQuantity(item.service.id, -1)} />
                <Text variant="titleMedium">{item.quantity}</Text>
                <IconButton icon="plus" onPress={() => changeQuantity(item.service.id, 1)} />
              </View>
            </Card.Content>
            {isOwner && (
              <Card.Content style={styles.labor}>
                <LaborPicker
                  value={{ laborCost: item.laborCost, workerId: item.workerId }}
                  onChange={(labor) => changeLabor(item.service.id, labor)}
                  rates={laborRates.data?.data ?? []}
                  workers={users.data?.data ?? []}
                />
              </Card.Content>
            )}
          </Card>
        ))}
        <Button icon="plus" mode="outlined" onPress={() => setPickerOpen(true)}>{id.order.addService}</Button>

        {isOwner && (
          <TextInput label={id.order.discount} value={discount} onChangeText={setDiscount} keyboardType="number-pad" />
        )}
        <TextInput label={`${id.order.notesLabel} (${id.common.optional})`} value={notes} onChangeText={setNotes} multiline />

        <Card>
          <Card.Content style={styles.summary}>
            <View style={styles.summaryRow}><Text>{id.order.subtotal}</Text><Text>{formatRupiah(subtotal)}</Text></View>
            {discountValue > 0 && (
              <View style={styles.summaryRow}><Text>{id.order.discountLabel}</Text><Text>-{formatRupiah(discountValue)}</Text></View>
            )}
            <View style={styles.summaryRow}>
              <Text variant="titleMedium">{id.order.totalLabel}</Text>
              <Text variant="titleMedium">{formatRupiah(total)}</Text>
            </View>
          </Card.Content>
        </Card>

        <HelperText type="error" visible={Boolean(error)}>{error}</HelperText>
        <Button mode="contained" loading={createOrder.isPending} disabled={!canSave} onPress={save}>{id.common.save}</Button>
      </ScrollView>

      <FormModal visible={pickerOpen} title={id.order.pickService} onDismiss={() => setPickerOpen(false)}>
        {services.isLoading && <ActivityIndicator />}
        {services.isError && <Text>{id.common.loadError}</Text>}
        {services.data && services.data.data.length === 0 && <Text style={styles.muted}>{id.order.noActiveServices}</Text>}
        {(services.data?.data ?? []).map((service) => (
          <List.Item
            key={service.id}
            title={service.name}
            description={`${formatRupiah(service.price)} / ${serviceUnitLabel(service.unit)}`}
            onPress={() => addService(service)}
          />
        ))}
      </FormModal>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: { padding: 20, gap: 12 },
  muted: { color: '#666' },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  itemInfo: { flex: 1, gap: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  labor: { paddingTop: 8 },
  summary: { gap: 6 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
})
