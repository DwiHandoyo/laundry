import { useState } from 'react'
import { Image, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Button, Card, IconButton, List, Snackbar, Text, TextInput } from 'react-native-paper'
import * as ImagePicker from 'expo-image-picker'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { File } from 'expo-file-system'
import type { BankAccountResponse } from '@laundry/shared'
import { FormModal } from '@/components/FormModal'
import { QueryState } from '@/components/QueryState'
import { ScreenHeader } from '@/components/ScreenHeader'
import {
  useDeleteBankAccount,
  useOrganization,
  useOrganizationLogo,
  useRemoveLogo,
  useSaveBankAccount,
  useUpdateOrganization,
  useUploadLogo,
} from '@/hooks/useOrganization'
import { errorMessage } from '@/lib/api'
import { id } from '@/lib/i18n'
import { useAuthStore } from '@/store/auth'
import { dangerColor } from '@/theme'

/** Logo diperkecil ke persegi 512 px JPEG sebelum diunggah — jauh di bawah batas 512 KB server. */
const LOGO_SIZE = 512

async function pickLogo(): Promise<FormData | 'denied' | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!permission.granted) return 'denied'

  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  })
  if (picked.canceled || !picked.assets[0]) return null

  const context = ImageManipulator.manipulate(picked.assets[0].uri)
  context.resize({ width: LOGO_SIZE, height: LOGO_SIZE })
  const rendered = await context.renderAsync()
  const image = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 })

  const form = new FormData()
  if (Platform.OS === 'web') {
    // Di web, uri berupa blob/data URL — kirim sebagai Blob sungguhan.
    form.append('file', await (await fetch(image.uri)).blob(), 'logo.jpg')
  } else {
    // Sejak SDK 58, fetch global adalah expo/fetch, yang TIDAK mendukung objek RN lama
    // { uri, name, type } (gagal sebelum request terkirim). File dari expo-file-system
    // mengimplementasikan Blob (bytes()/type/name), jadi dikirim sebagai file sungguhan.
    form.append('file', new File(image.uri) as unknown as Blob, 'logo.jpg')
  }
  return form
}

export default function OrganizationScreen() {
  const isOwner = useAuthStore((state) => state.user?.role === 'OWNER')
  const organization = useOrganization()
  const data = organization.data
  const logo = useOrganizationLogo(data?.logoUpdatedAt)
  const updateOrganization = useUpdateOrganization()
  const uploadLogo = useUploadLogo()
  const removeLogo = useRemoveLogo()
  const saveBank = useSaveBankAccount()
  const deleteBank = useDeleteBankAccount()

  const [message, setMessage] = useState('')

  // Form informasi usaha
  const [infoOpen, setInfoOpen] = useState(false)
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [phone, setPhone] = useState('')
  const [infoError, setInfoError] = useState('')

  // Form rekening
  const [bankOpen, setBankOpen] = useState(false)
  const [editingBank, setEditingBank] = useState<BankAccountResponse | null>(null)
  const [bankName, setBankName] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [accountHolder, setAccountHolder] = useState('')
  const [bankError, setBankError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const openInfo = () => {
    if (!data) return
    setName(data.name)
    setAddress(data.address ?? '')
    setPhone(data.phone ?? '')
    setInfoError('')
    setInfoOpen(true)
  }

  const submitInfo = async () => {
    setInfoError('')
    try {
      await updateOrganization.mutateAsync({ name: name.trim(), address: address.trim() || null, phone: phone.trim() || null })
      setInfoOpen(false)
      setMessage(id.organization.saved)
    } catch (cause) {
      setInfoError(errorMessage(cause, id.common.saveError))
    }
  }

  const changeLogo = async () => {
    try {
      const form = await pickLogo()
      if (form === 'denied') return setMessage(id.organization.permissionDenied)
      if (!form) return
      await uploadLogo.mutateAsync(form)
      setMessage(id.organization.logoUpdated)
    } catch (cause) {
      setMessage(errorMessage(cause, id.common.saveError))
    }
  }

  const deleteLogo = async () => {
    try {
      await removeLogo.mutateAsync()
      setMessage(id.organization.logoRemoved)
    } catch (cause) {
      setMessage(errorMessage(cause, id.common.saveError))
    }
  }

  const openBank = (account: BankAccountResponse | null) => {
    setEditingBank(account)
    setBankName(account?.bankName ?? '')
    setAccountNumber(account?.accountNumber ?? '')
    setAccountHolder(account?.accountHolder ?? data?.name ?? '')
    setBankError('')
    setConfirmDelete(false)
    setBankOpen(true)
  }

  const submitBank = async () => {
    setBankError('')
    try {
      await saveBank.mutateAsync({
        id: editingBank?.id,
        bankName: bankName.trim(),
        accountNumber: accountNumber.trim(),
        accountHolder: accountHolder.trim(),
      })
      setBankOpen(false)
    } catch (cause) {
      setBankError(errorMessage(cause, id.common.saveError))
    }
  }

  // Hapus butuh dua ketukan — dialog konfirmasi bawaan tidak tersedia di semua platform.
  const removeBank = async () => {
    if (!editingBank) return
    if (!confirmDelete) return setConfirmDelete(true)
    try {
      await deleteBank.mutateAsync(editingBank.id)
      setBankOpen(false)
    } catch (cause) {
      setBankError(errorMessage(cause, id.common.saveError))
    }
  }

  const logoBusy = uploadLogo.isPending || removeLogo.isPending

  return (
    <View style={styles.screen}>
      <ScreenHeader title={id.organization.title} />
      <QueryState isLoading={organization.isLoading} isError={organization.isError} onRetry={() => organization.refetch()}>
        {data && (
          <ScrollView
            contentContainerStyle={styles.container}
            refreshControl={<RefreshControl refreshing={organization.isRefetching} onRefresh={() => void organization.refetch()} />}
          >
            {!isOwner && <Text style={styles.muted}>{id.organization.ownerOnly}</Text>}

            <Card>
              <Card.Title title={id.organization.logo} />
              <Card.Content style={styles.logoRow}>
                {logo.data ? (
                  <Image source={{ uri: logo.data }} style={styles.logo} accessibilityLabel={id.organization.logo} />
                ) : (
                  <View style={[styles.logo, styles.logoEmpty]}>
                    <Text style={styles.muted}>{data.logoUpdatedAt ? id.common.loading : id.organization.noLogo}</Text>
                  </View>
                )}
                {isOwner && (
                  <View style={styles.logoActions}>
                    <Button mode="outlined" icon="image-outline" loading={uploadLogo.isPending} disabled={logoBusy} onPress={changeLogo}>
                      {data.logoUpdatedAt ? id.organization.changeLogo : id.organization.pickLogo}
                    </Button>
                    {data.logoUpdatedAt && (
                      <Button textColor={dangerColor} loading={removeLogo.isPending} disabled={logoBusy} onPress={deleteLogo}>
                        {id.organization.removeLogo}
                      </Button>
                    )}
                    <Text variant="bodySmall" style={styles.muted}>{id.organization.logoHint}</Text>
                  </View>
                )}
              </Card.Content>
            </Card>

            <Card>
              <Card.Title
                title={id.organization.info}
                right={(props) => (isOwner ? <IconButton {...props} icon="pencil-outline" onPress={openInfo} /> : null)}
              />
              <Card.Content style={styles.gap}>
                <Field label={id.organization.name} value={data.name} />
                <Field label={id.organization.address} value={data.address} />
                <Field label={id.organization.phone} value={data.phone} />
              </Card.Content>
            </Card>

            <Card>
              <Card.Title
                title={id.organization.bankAccounts}
                right={(props) => (isOwner ? <IconButton {...props} icon="plus" onPress={() => openBank(null)} /> : null)}
              />
              <Card.Content>
                {data.bankAccounts.length === 0 && <Text style={styles.muted}>{id.organization.noBankAccounts}</Text>}
                {data.bankAccounts.map((account) => (
                  <List.Item
                    key={account.id}
                    title={`${account.bankName} · ${account.accountNumber}`}
                    description={account.accountHolder}
                    left={(props) => <List.Icon {...props} icon="bank-outline" />}
                    onPress={isOwner ? () => openBank(account) : undefined}
                  />
                ))}
              </Card.Content>
            </Card>
          </ScrollView>
        )}
      </QueryState>

      <FormModal
        visible={infoOpen}
        title={id.organization.edit}
        onDismiss={() => setInfoOpen(false)}
        onSubmit={submitInfo}
        submitting={updateOrganization.isPending}
        submitDisabled={name.trim() === ''}
        error={infoError}
      >
        <TextInput label={id.organization.name} value={name} onChangeText={setName} />
        <TextInput label={`${id.organization.address} (${id.common.optional})`} value={address} onChangeText={setAddress} multiline />
        <TextInput label={`${id.organization.phone} (${id.common.optional})`} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      </FormModal>

      <FormModal
        visible={bankOpen}
        title={editingBank ? id.organization.editBankAccount : id.organization.addBankAccount}
        onDismiss={() => setBankOpen(false)}
        onSubmit={submitBank}
        submitting={saveBank.isPending}
        submitDisabled={bankName.trim() === '' || accountNumber.trim() === '' || accountHolder.trim() === ''}
        error={bankError}
      >
        <TextInput label={id.organization.bankName} value={bankName} onChangeText={setBankName} />
        <TextInput label={id.organization.accountNumber} value={accountNumber} onChangeText={setAccountNumber} keyboardType="number-pad" />
        <TextInput label={id.organization.accountHolder} value={accountHolder} onChangeText={setAccountHolder} />
        {editingBank && (
          <Button textColor={dangerColor} loading={deleteBank.isPending} onPress={removeBank}>
            {confirmDelete ? id.organization.confirmDeleteBank : id.organization.deleteBankAccount}
          </Button>
        )}
      </FormModal>

      <Snackbar visible={message !== ''} onDismiss={() => setMessage('')} duration={3000}>{message}</Snackbar>
    </View>
  )
}

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <View>
      <Text variant="labelMedium" style={styles.muted}>{label}</Text>
      <Text variant="bodyLarge" style={value ? undefined : styles.muted}>{value || id.organization.notSet}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: { padding: 16, gap: 12 },
  gap: { gap: 12 },
  muted: { color: '#666' },
  logoRow: { flexDirection: 'row', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' },
  logo: { width: 96, height: 96, borderRadius: 12 },
  logoEmpty: { backgroundColor: '#EEE', alignItems: 'center', justifyContent: 'center', padding: 8 },
  logoActions: { flex: 1, minWidth: 160, gap: 4 },
})
