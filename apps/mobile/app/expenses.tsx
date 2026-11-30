import { useState } from 'react'
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native'
import { Button, Card, FAB, List, Snackbar, Text, TextInput } from 'react-native-paper'
import { EXPENSE_CATEGORY_VALUES, type ExpenseCategory, type ExpenseResponse } from '@laundry/shared'
import { ChoiceChips } from '@/components/ChoiceChips'
import { FormModal } from '@/components/FormModal'
import { monthOf, monthRange, type YearMonth } from '@/components/MonthCalendar'
import { MonthSwitcher } from '@/components/MonthSwitcher'
import { QueryState } from '@/components/QueryState'
import { ScreenHeader } from '@/components/ScreenHeader'
import { useCreateExpense, useDeleteExpense, useExpenses, useUpdateExpense } from '@/hooks/useExpenses'
import { errorMessage } from '@/lib/api'
import { formatRupiah, formatTanggal, isCalendarDate, parseAmount, shiftDay, todayKey } from '@/lib/format'
import { expenseCategoryLabel, id } from '@/lib/i18n'
import { useAuthStore } from '@/store/auth'
import { dangerColor } from '@/theme'

const categoryOptions = EXPENSE_CATEGORY_VALUES.map((value) => ({ value, label: expenseCategoryLabel(value) }))

export default function ExpensesScreen() {
  const isOwner = useAuthStore((state) => state.user?.role === 'OWNER')
  const today = todayKey()
  const [month, setMonth] = useState<YearMonth>(() => monthOf(today))
  const expenses = useExpenses(monthRange(month))
  const createExpense = useCreateExpense()
  const updateExpense = useUpdateExpense()
  const deleteExpense = useDeleteExpense()
  const items = expenses.data?.data ?? []

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ExpenseResponse | null>(null)
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState<ExpenseCategory>('SUPPLIES')
  const [spentOn, setSpentOn] = useState(today)
  const [description, setDescription] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const openForm = (expense: ExpenseResponse | null) => {
    setEditing(expense)
    setAmount(expense ? String(expense.amount) : '')
    setCategory(expense?.category ?? 'SUPPLIES')
    setSpentOn(expense?.spentOn ?? todayKey())
    setDescription(expense?.description ?? '')
    setConfirmDelete(false)
    setError('')
    setFormOpen(true)
  }

  const submit = async () => {
    setError('')
    if (!isCalendarDate(spentOn)) {
      setError(id.expenses.invalidDate)
      return
    }
    const input = {
      category,
      amount: parseAmount(amount),
      spentOn,
      description: description.trim() || null,
    }
    try {
      if (editing) await updateExpense.mutateAsync({ id: editing.id, ...input })
      else await createExpense.mutateAsync(input)
      setFormOpen(false)
      setMessage(id.expenses.saved)
      // Pindah ke bulan catatan itu, supaya pengguna langsung melihat hasilnya.
      setMonth(monthOf(spentOn))
    } catch (cause) {
      setError(errorMessage(cause, id.common.saveError))
    }
  }

  const remove = async () => {
    if (!editing) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    setError('')
    try {
      await deleteExpense.mutateAsync(editing.id)
      setFormOpen(false)
      setMessage(id.expenses.deleted)
    } catch (cause) {
      setError(errorMessage(cause, id.common.saveError))
    }
  }

  const pending = createExpense.isPending || updateExpense.isPending || deleteExpense.isPending

  return (
    <View style={styles.screen}>
      <ScreenHeader title={id.expenses.title} />
      <View style={styles.header}>
        <MonthSwitcher month={month} onChange={setMonth} loading={expenses.isFetching && !expenses.isLoading} max={monthOf(today)} />
        <Card mode="contained">
          <Card.Content>
            <Text variant="bodySmall" style={styles.muted}>{id.expenses.monthTotal}</Text>
            <Text variant="headlineSmall" style={styles.total}>{formatRupiah(expenses.data?.totalAmount ?? 0)}</Text>
            {!isOwner && <Text variant="bodySmall" style={styles.muted}>{id.expenses.mineOnly}</Text>}
          </Card.Content>
        </Card>
      </View>

      <QueryState
        isLoading={expenses.isLoading}
        isError={expenses.isError}
        onRetry={() => expenses.refetch()}
        isEmpty={items.length === 0}
        emptyText={id.expenses.empty}
      >
        <FlatList
          contentContainerStyle={styles.list}
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <List.Item
              title={expenseCategoryLabel(item.category)}
              description={[formatTanggal(item.spentOn), item.description, isOwner ? id.expenses.recordedBy(item.createdBy.name) : null]
                .filter(Boolean)
                .join(' · ')}
              descriptionNumberOfLines={2}
              right={() => <Text variant="titleSmall" style={styles.amount}>{formatRupiah(item.amount)}</Text>}
              onPress={isOwner ? () => openForm(item) : undefined}
            />
          )}
          refreshControl={<RefreshControl refreshing={expenses.isRefetching} onRefresh={() => void expenses.refetch()} />}
        />
      </QueryState>

      <FAB icon="plus" label={id.expenses.add} style={styles.fab} onPress={() => openForm(null)} />

      <FormModal
        visible={formOpen}
        title={editing ? id.expenses.edit : id.expenses.add}
        onDismiss={() => setFormOpen(false)}
        onSubmit={submit}
        submitting={createExpense.isPending || updateExpense.isPending}
        submitDisabled={parseAmount(amount) < 1 || pending}
        error={error}
      >
        <TextInput label={id.expenses.amount} value={amount} onChangeText={setAmount} keyboardType="number-pad" autoFocus={!editing} />
        {parseAmount(amount) > 0 && <Text style={styles.muted}>{formatRupiah(parseAmount(amount))}</Text>}
        <Text variant="labelLarge">{id.expenses.category}</Text>
        <ChoiceChips options={categoryOptions} value={category} onChange={setCategory} />
        <TextInput label={id.expenses.date} value={spentOn} onChangeText={setSpentOn} keyboardType="numbers-and-punctuation" />
        <ChoiceChips
          options={[
            { value: today, label: id.expenses.today },
            { value: shiftDay(today, -1), label: id.expenses.yesterday },
          ]}
          value={spentOn}
          onChange={setSpentOn}
        />
        <TextInput
          label={`${id.expenses.description} (${id.common.optional})`}
          value={description}
          onChangeText={setDescription}
          multiline
        />
        {editing && (
          <Button
            mode={confirmDelete ? 'contained' : 'outlined'}
            icon="delete-outline"
            textColor={confirmDelete ? undefined : dangerColor}
            buttonColor={confirmDelete ? dangerColor : undefined}
            loading={deleteExpense.isPending}
            disabled={pending}
            onPress={remove}
          >
            {confirmDelete ? id.expenses.confirmDelete : id.expenses.delete}
          </Button>
        )}
      </FormModal>

      <Snackbar visible={message !== ''} onDismiss={() => setMessage('')} duration={2500}>{message}</Snackbar>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: 16, paddingBottom: 8, gap: 4 },
  muted: { color: '#666' },
  total: { color: dangerColor },
  amount: { alignSelf: 'center' },
  list: { paddingBottom: 96 },
  fab: { position: 'absolute', right: 16, bottom: 16 },
})
