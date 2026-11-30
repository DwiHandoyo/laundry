import type { PropsWithChildren } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native'
import { Button, HelperText, Modal, Portal, Text } from 'react-native-paper'
import { id } from '@/lib/i18n'

type Props = PropsWithChildren<{
  visible: boolean
  title: string
  onDismiss: () => void
  onSubmit?: () => void
  submitLabel?: string
  submitting?: boolean
  submitDisabled?: boolean
  error?: string
}>

/** Modal berisi form — dipakai sebagai "sheet" untuk tambah/ubah data. */
export function FormModal({
  visible,
  title,
  onDismiss,
  onSubmit,
  submitLabel = id.common.save,
  submitting,
  submitDisabled,
  error,
  children,
}: Props) {
  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.modal}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            <Text variant="titleLarge">{title}</Text>
            {children}
            <HelperText type="error" visible={Boolean(error)}>{error}</HelperText>
            {onSubmit && (
              <Button mode="contained" loading={submitting} disabled={submitting || submitDisabled} onPress={onSubmit}>
                {submitLabel}
              </Button>
            )}
            <Button onPress={onDismiss} disabled={submitting}>{onSubmit ? id.common.cancel : id.common.close}</Button>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </Portal>
  )
}

const styles = StyleSheet.create({
  modal: { backgroundColor: 'white', margin: 16, borderRadius: 12, maxHeight: '90%' },
  body: { padding: 20, gap: 12 },
})
