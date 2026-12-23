import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Button, Card, Divider, Snackbar, Text, TextInput } from 'react-native-paper'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { PAYMENT_METHOD_VALUES, type OrderStatus, type PaymentMethod } from '@laundry/shared'
import { ChoiceChips } from '@/components/ChoiceChips'
import { FormModal } from '@/components/FormModal'
import { LaborPicker, type LaborValue } from '@/components/LaborPicker'
import { LoyaltyCard } from '@/components/LoyaltyCard'
import { QueryState } from '@/components/QueryState'
import { ScreenHeader } from '@/components/ScreenHeader'
import { StatusChip } from '@/components/StatusChip'
import { useLaborRates, useSetItemLabor } from '@/hooks/useLabor'
import { useOrder, useRecordPayment, useUpdateOrderStatus } from '@/hooks/useOrders'
import { useUsers } from '@/hooks/useUsers'
import { useAuthStore } from '@/store/auth'
import { errorMessage } from '@/lib/api'
import { formatRupiah, formatTanggal, formatTanggalJam, isOverdue, parseAmount } from '@/lib/format'
import { id, orderStatusAction, orderStatusLabel, paymentMethodLabel, paymentStatusLabel, serviceUnitLabel } from '@/lib/i18n'
import { dangerColor, successColor } from '@/theme'

const methodOptions = PAYMENT_METHOD_VALUES.map((value) => ({ value, label: paymentMethodLabel(value) }))

export default function OrderDetailScreen() {
  const router = useRouter()
  const { id: orderId } = useLocalSearchParams<{ id: string }>()
  const order = useOrder(orderId)
  const updateStatus = useUpdateOrderStatus(orderId)
  const recordPayment = useRecordPayment(orderId)
  const isOwner = useAuthStore((state) => state.user?.role === 'OWNER')
  const laborRates = useLaborRates(isOwner)
  const users = useUsers(isOwner)
  const setItemLabor = useSetItemLabor(orderId)

  // Dialog "Mulai Kerjakan" (owner): karyawan per item, dikirim bersama perubahan status.
  const [startOpen, setStartOpen] = useState(false)
  const [startWorkers, setStartWorkers] = useState<Record<string, string | null>>({})
  const [startError, setStartError] = useState('')

  const [laborItemId, setLaborItemId] = useState<string | null>(null)
  const [laborDraft, setLaborDraft] = useState<LaborValue>({ laborCost: null, workerId: null })
  const [laborError, setLaborError] = useState('')

  const [message, setMessage] = useState('')
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelError, setCancelError] = useState('')
  const [payOpen, setPayOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('CASH')
  const [payError, setPayError] = useState('')

  const data = order.data
  const remaining = data ? data.total - data.paidAmount : 0
  const canPay = data !== undefined && data.status !== 'CANCELLED' && remaining > 0

  const changeStatus = async (status: OrderStatus) => {
    if (status === 'CANCELLED') {
      setCancelReason('')
      setCancelError('')
      setCancelOpen(true)
      return
    }
    if (status === 'IN_PROGRESS' && isOwner && data) {
      setStartWorkers(Object.fromEntries(data.items.map((item) => [item.id, item.worker?.id ?? null])))
      setStartError('')
      setStartOpen(true)
      return
    }
    try {
      await updateStatus.mutateAsync({ status })
      setMessage(id.order.updated)
    } catch (cause) {
      setMessage(errorMessage(cause, id.common.saveError))
    }
  }

  const confirmCancel = async () => {
    setCancelError('')
    try {
      await updateStatus.mutateAsync({ status: 'CANCELLED', note: cancelReason.trim() })
      setCancelOpen(false)
      setMessage(id.order.updated)
    } catch (cause) {
      setCancelError(errorMessage(cause, id.common.saveError))
    }
  }

  const openPayment = () => {
    setAmount(String(remaining))
    setPayError('')
    setPayOpen(true)
  }

  const confirmStart = async () => {
    if (!data) return
    setStartError('')
    // Kirim hanya item yang karyawannya berubah.
    const itemWorkers = data.items
      .filter((item) => (item.worker?.id ?? null) !== (startWorkers[item.id] ?? null))
      .map((item) => ({ itemId: item.id, workerId: startWorkers[item.id] ?? null }))
    try {
      await updateStatus.mutateAsync({ status: 'IN_PROGRESS', ...(itemWorkers.length ? { itemWorkers } : {}) })
      setStartOpen(false)
      setMessage(id.order.updated)
    } catch (cause) {
      setStartError(errorMessage(cause, id.common.saveError))
    }
  }

  const workerOptions = [
    { value: 'none', label: id.labor.none },
    ...(users.data?.data ?? []).filter((user) => user.isActive).map((user) => ({ value: user.id, label: user.name })),
  ]

  const openLabor = (itemId: string, value: LaborValue) => {
    setLaborItemId(itemId)
    setLaborDraft(value)
    setLaborError('')
  }

  const saveLabor = async () => {
    if (!laborItemId) return
    setLaborError('')
    try {
      await setItemLabor.mutateAsync({ itemId: laborItemId, ...laborDraft })
      setLaborItemId(null)
      setMessage(id.labor.saved)
    } catch (cause) {
      setLaborError(errorMessage(cause, id.common.saveError))
    }
  }

  const confirmPayment = async () => {
    setPayError('')
    try {
      await recordPayment.mutateAsync({ amount: parseAmount(amount), method })
      setPayOpen(false)
      setMessage(id.order.paymentRecorded)
    } catch (cause) {
      setPayError(errorMessage(cause, id.common.saveError))
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader title={data?.orderNumber ?? id.order.detail} />
      <QueryState isLoading={order.isLoading} isError={order.isError} onRetry={() => order.refetch()}>
        {data && (
          <ScrollView
            contentContainerStyle={styles.container}
            refreshControl={<RefreshControl refreshing={order.isRefetching} onRefresh={() => void order.refetch()} />}
          >
            <View style={styles.row}>
              <StatusChip status={data.status} />
              {isOverdue(data.status, data.estimatedDoneAt) && <Text style={styles.danger}>{id.order.overdue}</Text>}
              <Button
                mode="contained-tonal"
                icon="file-document-outline"
                compact
                style={styles.invoiceButton}
                onPress={() => router.push({ pathname: '/invoice/[id]', params: { id: data.id } })}
              >
                {id.invoice.open}
              </Button>
            </View>

            <Card>
              <Card.Content style={styles.gap}>
                <Text variant="titleMedium">{data.customer.name}</Text>
                <Text>{data.customer.phone}</Text>
                <Divider />
                <Text variant="bodySmall" style={styles.muted}>
                  {id.order.received}: {formatTanggalJam(data.receivedAt)}
                </Text>
                <Text variant="bodySmall" style={styles.muted}>
                  {id.order.estimatedDone}: {formatTanggal(data.estimatedDoneAt)}
                </Text>
                <Text variant="bodySmall" style={styles.muted}>{id.order.createdBy(data.createdBy.name)}</Text>
                {data.notes ? <Text>{data.notes}</Text> : null}
                {data.status === 'CANCELLED' && data.cancelReason ? (
                  <Text style={styles.danger}>{id.order.cancelledReason}: {data.cancelReason}</Text>
                ) : null}
              </Card.Content>
            </Card>

            <Card>
              <Card.Title title={id.order.items} />
              <Card.Content style={styles.gap}>
                {data.items.map((item) => (
                  <View key={item.id} style={styles.line}>
                    <View style={styles.flex}>
                      <Text variant="titleSmall">{item.serviceName}</Text>
                      <Text variant="bodySmall" style={styles.muted}>
                        {item.quantity} {serviceUnitLabel(item.serviceUnit)} × {formatRupiah(item.unitPrice)}
                      </Text>
                      {item.freeQuantity > 0 && (
                        <Text variant="bodySmall" style={{ color: successColor }}>{id.loyalty.freeLine(item.freeQuantity)}</Text>
                      )}
                      {item.notes ? <Text variant="bodySmall">{item.notes}</Text> : null}
                      {isOwner && (
                        <View style={styles.laborRow}>
                          <Text variant="bodySmall" style={item.laborCost == null ? styles.warning : styles.muted}>
                            {item.laborCost == null
                              ? id.labor.notSet
                              : `${id.labor.summary(formatRupiah(item.laborCost), item.quantity, formatRupiah(item.laborCost * item.quantity))}${
                                  item.worker ? ` · ${id.labor.by(item.worker.name)}` : ''
                                }`}
                          </Text>
                          {data.status !== 'CANCELLED' && (
                            <Button
                              compact
                              mode="text"
                              onPress={() => openLabor(item.id, { laborCost: item.laborCost ?? null, workerId: item.worker?.id ?? null })}
                            >
                              {id.labor.set}
                            </Button>
                          )}
                        </View>
                      )}
                    </View>
                    <Text>{formatRupiah(item.subtotal)}</Text>
                  </View>
                ))}
                <Divider />
                <View style={styles.line}><Text>{id.order.subtotal}</Text><Text>{formatRupiah(data.subtotal)}</Text></View>
                {data.discount > 0 && (
                  <View style={styles.line}><Text>{id.order.discountLabel}</Text><Text>-{formatRupiah(data.discount)}</Text></View>
                )}
                {data.voucherDiscount > 0 && (
                  <View style={styles.line}>
                    <Text style={{ color: successColor }}>{id.loyalty.voucherLine(data.voucherCount)}</Text>
                    <Text style={{ color: successColor }}>-{formatRupiah(data.voucherDiscount)}</Text>
                  </View>
                )}
                <View style={styles.line}>
                  <Text variant="titleMedium">{id.order.totalLabel}</Text>
                  <Text variant="titleMedium">{formatRupiah(data.total)}</Text>
                </View>
              </Card.Content>
            </Card>

            {data.loyalty && <LoyaltyCard loyalty={data.loyalty} compact />}

            <Card>
              <Card.Title title={id.order.payment} subtitle={paymentStatusLabel(data.paymentStatus)} />
              <Card.Content style={styles.gap}>
                <View style={styles.line}>
                  <Text>{id.order.paid}</Text>
                  <Text>{formatRupiah(data.paidAmount)}{data.paymentMethod ? ` · ${paymentMethodLabel(data.paymentMethod)}` : ''}</Text>
                </View>
                <View style={styles.line}><Text>{id.order.remaining}</Text><Text>{formatRupiah(Math.max(remaining, 0))}</Text></View>
                {canPay && <Button mode="outlined" icon="cash" onPress={openPayment}>{id.order.recordPayment}</Button>}
              </Card.Content>
            </Card>

            {(data.allowedTransitions ?? []).length > 0 && (
              <View style={styles.gap}>
                {(data.allowedTransitions ?? []).map((status) => (
                  <Button
                    key={status}
                    mode={status === 'CANCELLED' ? 'outlined' : 'contained'}
                    textColor={status === 'CANCELLED' ? dangerColor : undefined}
                    loading={updateStatus.isPending && updateStatus.variables?.status === status}
                    disabled={updateStatus.isPending}
                    onPress={() => changeStatus(status)}
                  >
                    {orderStatusAction(status)}
                  </Button>
                ))}
              </View>
            )}

            <Card>
              <Card.Title title={id.order.timeline} />
              <Card.Content style={styles.gap}>
                {(data.statusHistory ?? []).map((entry) => (
                  <View key={entry.id}>
                    <Text variant="titleSmall">{orderStatusLabel(entry.toStatus)}</Text>
                    <Text variant="bodySmall" style={styles.muted}>
                      {formatTanggalJam(entry.createdAt)} · {entry.changedBy.name}
                    </Text>
                    {entry.note ? <Text variant="bodySmall">{entry.note}</Text> : null}
                  </View>
                ))}
              </Card.Content>
            </Card>
          </ScrollView>
        )}
      </QueryState>

      <FormModal
        visible={cancelOpen}
        title={id.order.cancelTitle}
        onDismiss={() => setCancelOpen(false)}
        onSubmit={confirmCancel}
        submitLabel={id.order.cancelConfirm}
        submitting={updateStatus.isPending}
        submitDisabled={cancelReason.trim() === ''}
        error={cancelError}
      >
        <TextInput label={id.order.cancelReason} value={cancelReason} onChangeText={setCancelReason} multiline />
      </FormModal>

      <FormModal
        visible={payOpen}
        title={id.order.recordPayment}
        onDismiss={() => setPayOpen(false)}
        onSubmit={confirmPayment}
        submitting={recordPayment.isPending}
        submitDisabled={parseAmount(amount) < 1}
        error={payError}
      >
        <Text>{id.order.remaining}: {formatRupiah(Math.max(remaining, 0))}</Text>
        <TextInput label={id.order.paymentAmount} value={amount} onChangeText={setAmount} keyboardType="number-pad" />
        <Button onPress={() => setAmount(String(remaining))}>{id.order.payFull}</Button>
        <Text variant="labelLarge">{id.order.paymentMethod}</Text>
        <ChoiceChips options={methodOptions} value={method} onChange={setMethod} />
      </FormModal>

      <FormModal
        visible={startOpen}
        title={id.labor.startTitle}
        onDismiss={() => setStartOpen(false)}
        onSubmit={confirmStart}
        submitLabel={id.labor.startConfirm}
        submitting={updateStatus.isPending}
        error={startError}
      >
        <Text variant="bodySmall" style={styles.muted}>{id.labor.startHint}</Text>
        {data?.items.map((item) => (
          <View key={item.id} style={styles.gap}>
            <Text variant="titleSmall">
              {item.serviceName} · {item.quantity} {serviceUnitLabel(item.serviceUnit)}
            </Text>
            <ChoiceChips
              options={workerOptions}
              value={startWorkers[item.id] ?? 'none'}
              onChange={(next) => setStartWorkers((current) => ({ ...current, [item.id]: next === 'none' ? null : next }))}
            />
          </View>
        ))}
      </FormModal>

      <FormModal
        visible={laborItemId !== null}
        title={id.labor.edit}
        onDismiss={() => setLaborItemId(null)}
        onSubmit={saveLabor}
        submitting={setItemLabor.isPending}
        error={laborError}
      >
        <Text variant="titleSmall">{data?.items.find((item) => item.id === laborItemId)?.serviceName}</Text>
        <LaborPicker
          value={laborDraft}
          onChange={setLaborDraft}
          rates={laborRates.data?.data ?? []}
          workers={users.data?.data ?? []}
        />
      </FormModal>

      <Snackbar visible={message !== ''} onDismiss={() => setMessage('')} duration={3000}>{message}</Snackbar>
    </View>
  )
}


const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: { padding: 16, gap: 12 },
  gap: { gap: 8 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  invoiceButton: { marginLeft: 'auto' },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  flex: { flex: 1 },
  muted: { color: '#666' },
  danger: { color: dangerColor },
  warning: { color: '#E65100' },
  laborRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
})
