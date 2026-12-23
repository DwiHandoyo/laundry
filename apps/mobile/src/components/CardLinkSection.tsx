import { useEffect, useState } from 'react'
import { Linking, Share, StyleSheet, View } from 'react-native'
import { Button, Card, HelperText, Text } from 'react-native-paper'
import { formatCardCode } from '@laundry/shared'
import { useRotateCardCode } from '@/hooks/useCustomers'
import { errorMessage } from '@/lib/api'
import { cardShareMessage, cardUrl, whatsappUrl } from '@/lib/cardLink'
import { id } from '@/lib/i18n'
import { useAuthStore } from '@/store/auth'
import { dangerColor } from '@/theme'

type Props = { customerId: string; customerName: string; phone: string; cardCode: string }

/** Link halaman publik /kartu/:kode untuk dikirim ke pelanggan. */
export function CardLinkSection({ customerId, customerName, phone, cardCode }: Props) {
  const organizationName = useAuthStore((state) => state.user?.organization?.name)
  const rotate = useRotateCardCode(customerId)
  const [confirmRotate, setConfirmRotate] = useState(false)
  const [error, setError] = useState('')
  const message = cardShareMessage(customerName, organizationName, cardCode)

  // Konfirmasi ganti kode kedaluwarsa sendiri supaya tidak tertekan tanpa sengaja nanti.
  useEffect(() => {
    if (!confirmRotate) return
    const timer = setTimeout(() => setConfirmRotate(false), 4000)
    return () => clearTimeout(timer)
  }, [confirmRotate])

  const onRotate = async () => {
    if (!confirmRotate) return setConfirmRotate(true)
    setConfirmRotate(false)
    setError('')
    try {
      await rotate.mutateAsync()
    } catch (cause) {
      setError(errorMessage(cause, id.loyalty.rotateError))
    }
  }

  return (
    <Card mode="outlined">
      <Card.Title title={id.loyalty.onlineTitle} />
      <Card.Content style={styles.content}>
        <Text variant="bodySmall" style={styles.muted}>{id.loyalty.onlineHint}</Text>
        <View>
          <Text variant="bodySmall" style={styles.muted}>{id.loyalty.code}</Text>
          <Text variant="headlineSmall" style={styles.code} selectable>{formatCardCode(cardCode)}</Text>
          <Text variant="bodySmall" selectable>{cardUrl(cardCode)}</Text>
        </View>
        <Button mode="contained" icon="whatsapp" onPress={() => void Linking.openURL(whatsappUrl(phone, message))}>
          {id.loyalty.sendWhatsApp}
        </Button>
        <View style={styles.row}>
          <Button style={styles.flex} mode="outlined" icon="share-variant" onPress={() => void Share.share({ message })}>
            {id.loyalty.share}
          </Button>
          <Button style={styles.flex} mode="outlined" icon="open-in-new" onPress={() => void Linking.openURL(cardUrl(cardCode))}>
            {id.loyalty.open}
          </Button>
        </View>
        <Button
          mode={confirmRotate ? 'contained' : 'text'}
          icon="refresh"
          loading={rotate.isPending}
          textColor={confirmRotate ? undefined : dangerColor}
          buttonColor={confirmRotate ? dangerColor : undefined}
          onPress={() => void onRotate()}
        >
          {confirmRotate ? id.loyalty.rotateConfirm : id.loyalty.rotate}
        </Button>
        <HelperText type="error" visible={Boolean(error)}>{error}</HelperText>
      </Card.Content>
    </Card>
  )
}

const styles = StyleSheet.create({
  content: { gap: 10 },
  muted: { color: '#666' },
  code: { fontWeight: '700', letterSpacing: 2 },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
})
