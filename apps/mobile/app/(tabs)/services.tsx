import { useState } from 'react'
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native'
import { FAB, List, Switch, Text, TextInput } from 'react-native-paper'
import {
  SERVICE_CATEGORY_VALUES,
  SERVICE_UNIT_VALUES,
  type ServiceCategory,
  type ServiceResponse,
  type ServiceUnit,
} from '@laundry/shared'
import { ChoiceChips } from '@/components/ChoiceChips'
import { FormModal } from '@/components/FormModal'
import { QueryState } from '@/components/QueryState'
import { useCreateService, useServices, useUpdateService } from '@/hooks/useServices'
import { errorMessage } from '@/lib/api'
import { formatRupiah, parseAmount } from '@/lib/format'
import { id, serviceCategoryLabel, serviceUnitLabel } from '@/lib/i18n'

const categoryOptions = SERVICE_CATEGORY_VALUES.map((value) => ({ value, label: serviceCategoryLabel(value) }))
const unitOptions = SERVICE_UNIT_VALUES.map((value) => ({ value, label: serviceUnitLabel(value) }))

export default function ServicesScreen() {
  const [showInactive, setShowInactive] = useState(false)
  const services = useServices(!showInactive)
  const createService = useCreateService()
  const updateService = useUpdateService()
  const items = services.data?.data ?? []

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ServiceResponse | null>(null)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [category, setCategory] = useState<ServiceCategory>('SHOE_LAUNDRY')
  const [unit, setUnit] = useState<ServiceUnit>('PAIR')
  const [price, setPrice] = useState('')
  const [days, setDays] = useState('3')
  const [description, setDescription] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [error, setError] = useState('')

  const openForm = (service: ServiceResponse | null) => {
    setEditing(service)
    setCode(service?.code ?? '')
    setName(service?.name ?? '')
    setCategory(service?.category ?? 'SHOE_LAUNDRY')
    setUnit(service?.unit ?? 'PAIR')
    setPrice(service ? String(service.price) : '')
    setDays(service ? String(service.estimatedDays) : '3')
    setDescription(service?.description ?? '')
    setIsActive(service?.isActive ?? true)
    setError('')
    setFormOpen(true)
  }

  const submit = async () => {
    setError('')
    const common = {
      name: name.trim(),
      category,
      unit,
      price: parseAmount(price),
      estimatedDays: parseAmount(days),
      description: description.trim() || null,
    }
    try {
      if (editing) await updateService.mutateAsync({ id: editing.id, ...common, isActive })
      else await createService.mutateAsync({ code: code.trim().toUpperCase(), ...common })
      setFormOpen(false)
    } catch (cause) {
      setError(errorMessage(cause, id.common.saveError))
    }
  }

  const pending = createService.isPending || updateService.isPending

  return (
    <View style={styles.screen}>
      <View style={styles.filter}>
        <Text>{id.services.showInactive}</Text>
        <Switch value={showInactive} onValueChange={setShowInactive} />
      </View>
      <QueryState
        isLoading={services.isLoading}
        isError={services.isError}
        onRetry={() => services.refetch()}
        isEmpty={items.length === 0}
        emptyText={id.services.empty}
      >
        <FlatList
          contentContainerStyle={styles.list}
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <List.Item
              title={item.name}
              description={`${serviceCategoryLabel(item.category)} · ${formatRupiah(item.price)} / ${serviceUnitLabel(item.unit)} · ${id.services.days(item.estimatedDays)}${
                item.isActive ? '' : ` · ${id.common.inactive}`
              }`}
              descriptionNumberOfLines={2}
              onPress={() => openForm(item)}
            />
          )}
          refreshControl={<RefreshControl refreshing={services.isRefetching} onRefresh={() => void services.refetch()} />}
        />
      </QueryState>
      <FAB icon="plus" style={styles.fab} onPress={() => openForm(null)} />

      <FormModal
        visible={formOpen}
        title={editing ? id.services.edit : id.services.add}
        onDismiss={() => setFormOpen(false)}
        onSubmit={submit}
        submitting={pending}
        submitDisabled={name.trim() === '' || (!editing && code.trim() === '') || price === ''}
        error={error}
      >
        <TextInput
          label={editing ? id.services.codeLocked : id.services.code}
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          disabled={Boolean(editing)}
        />
        <TextInput label={id.services.name} value={name} onChangeText={setName} />
        <Text variant="labelLarge">{id.services.category}</Text>
        <ChoiceChips options={categoryOptions} value={category} onChange={setCategory} />
        <Text variant="labelLarge">{id.services.unit}</Text>
        <ChoiceChips options={unitOptions} value={unit} onChange={setUnit} />
        <TextInput label={id.services.price} value={price} onChangeText={setPrice} keyboardType="number-pad" />
        <TextInput label={id.services.estimatedDays} value={days} onChangeText={setDays} keyboardType="number-pad" />
        <TextInput
          label={`${id.services.description} (${id.common.optional})`}
          value={description}
          onChangeText={setDescription}
          multiline
        />
        {editing && (
          <View style={styles.filter}>
            <Text>{id.services.isActive}</Text>
            <Switch value={isActive} onValueChange={setIsActive} />
          </View>
        )}
      </FormModal>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  filter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8 },
  list: { paddingBottom: 96 },
  fab: { position: 'absolute', right: 16, bottom: 16 },
})
