import { createElement, useMemo, useState } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import { Button, Snackbar } from 'react-native-paper'
import { useLocalSearchParams } from 'expo-router'
import { WebView } from 'react-native-webview'
import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { File, Paths } from 'expo-file-system'
import { QueryState } from '@/components/QueryState'
import { ScreenHeader } from '@/components/ScreenHeader'
import { useOrder } from '@/hooks/useOrders'
import { useOrganization, useOrganizationLogo } from '@/hooks/useOrganization'
import { errorMessage } from '@/lib/api'
import { id } from '@/lib/i18n'
import { buildInvoiceHtml, invoiceFileName } from '@/lib/invoice'

/** PDF dari expo-print bernama acak — beri nama yang jelas sebelum dikirim lewat WhatsApp/email. */
async function renderPdf(html: string, fileName: string): Promise<string> {
  const { uri } = await Print.printToFileAsync({ html })
  const target = new File(Paths.cache, fileName)
  if (target.exists) target.delete()
  await new File(uri).move(target)
  return target.uri
}

export default function InvoiceScreen() {
  const { id: orderId } = useLocalSearchParams<{ id: string }>()
  const order = useOrder(orderId)
  const organization = useOrganization()
  const logo = useOrganizationLogo(organization.data?.logoUpdatedAt)
  const [busy, setBusy] = useState<'share' | 'print' | null>(null)
  const [message, setMessage] = useState('')

  // Tunggu logo selesai dimuat (bila ada), supaya PDF tidak tercetak tanpa logo.
  const logoPending = Boolean(organization.data?.logoUpdatedAt) && logo.isLoading
  const html = useMemo(
    () =>
      order.data && organization.data && !logoPending
        ? buildInvoiceHtml(order.data, organization.data, logo.data)
        : null,
    [order.data, organization.data, logo.data, logoPending],
  )

  const share = async () => {
    if (!html || !order.data) return
    setBusy('share')
    try {
      if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) {
        setMessage(id.invoice.shareUnavailable)
        await Print.printAsync({ html })
        return
      }
      const uri = await renderPdf(html, invoiceFileName(order.data))
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        UTI: 'com.adobe.pdf',
        dialogTitle: id.invoice.shareDialog,
      })
    } catch (cause) {
      setMessage(errorMessage(cause, id.invoice.failed))
    } finally {
      setBusy(null)
    }
  }

  const print = async () => {
    if (!html) return
    setBusy('print')
    try {
      await Print.printAsync({ html })
    } catch (cause) {
      setMessage(errorMessage(cause, id.invoice.failed))
    } finally {
      setBusy(null)
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader title={order.data ? id.invoice.screenTitle(order.data.orderNumber) : id.invoice.open} />
      <QueryState
        isLoading={order.isLoading || organization.isLoading || logoPending}
        isError={order.isError || organization.isError}
        onRetry={() => {
          void order.refetch()
          void organization.refetch()
        }}
      >
        {html && (
          <>
            <View style={styles.preview}>
              {Platform.OS === 'web' ? (
                // react-native-webview tidak mendukung web; iframe srcDoc menampilkan HTML yang sama.
                createElement('iframe', { srcDoc: html, style: { border: 0, width: '100%', height: '100%' }, title: 'invoice' })
              ) : (
                <WebView
                  originWhitelist={['about:*', 'data:*']}
                  source={{ html }}
                  javaScriptEnabled={false}
                  style={styles.webview}
                />
              )}
            </View>
            <View style={styles.actions}>
              <Button
                mode="contained"
                icon="share-variant"
                style={styles.action}
                loading={busy === 'share'}
                disabled={busy !== null}
                onPress={share}
              >
                {id.invoice.share}
              </Button>
              <Button
                mode="outlined"
                icon="printer"
                style={styles.action}
                loading={busy === 'print'}
                disabled={busy !== null}
                onPress={print}
              >
                {id.invoice.print}
              </Button>
            </View>
          </>
        )}
      </QueryState>
      <Snackbar visible={message !== ''} onDismiss={() => setMessage('')} duration={3000}>{message}</Snackbar>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  preview: { flex: 1, margin: 12, borderRadius: 8, overflow: 'hidden', backgroundColor: '#FFF' },
  webview: { flex: 1 },
  actions: { flexDirection: 'row', gap: 12, padding: 12, paddingTop: 0 },
  action: { flex: 1 },
})
