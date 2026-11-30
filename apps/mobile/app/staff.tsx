import { useState } from 'react'
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native'
import { FAB, List, Switch, Text, TextInput } from 'react-native-paper'
import { ROLE_VALUES, type Role, type UserResponse } from '@laundry/shared'
import { ChoiceChips } from '@/components/ChoiceChips'
import { FormModal } from '@/components/FormModal'
import { QueryState } from '@/components/QueryState'
import { ScreenHeader } from '@/components/ScreenHeader'
import { useCreateUser, useUpdateUser, useUsers } from '@/hooks/useUsers'
import { errorMessage } from '@/lib/api'
import { id } from '@/lib/i18n'
import { useAuthStore } from '@/store/auth'

const roleLabel = (role: Role) => (role === 'OWNER' ? id.roles.owner : id.roles.staff)
const roleOptions = ROLE_VALUES.map((value) => ({ value, label: roleLabel(value) }))

export default function StaffScreen() {
  const currentUserId = useAuthStore((state) => state.user?.id)
  const users = useUsers()
  const createUser = useCreateUser()
  const updateUser = useUpdateUser()
  const items = users.data?.data ?? []

  const [formOpen, setFormOpen] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<Role>('STAFF')
  const [error, setError] = useState('')
  const [toggleError, setToggleError] = useState('')

  // Ubah peran akun lain. Peran akun sendiri tidak bisa diubah dari sini, supaya pemilik
  // tidak mengunci dirinya sendiri; server juga menolak menurunkan pemilik aktif terakhir.
  const [editing, setEditing] = useState<UserResponse | null>(null)
  const [editRole, setEditRole] = useState<Role>('STAFF')
  const [editError, setEditError] = useState('')

  const openEdit = (user: UserResponse) => {
    setEditing(user)
    setEditRole(user.role)
    setEditError('')
  }

  const submitEdit = async () => {
    if (!editing) return
    setEditError('')
    try {
      await updateUser.mutateAsync({ id: editing.id, role: editRole })
      setEditing(null)
    } catch (cause) {
      setEditError(errorMessage(cause, id.common.saveError))
    }
  }

  const openForm = () => {
    setName('')
    setEmail('')
    setPhone('')
    setPassword('')
    setRole('STAFF')
    setError('')
    setFormOpen(true)
  }

  const submit = async () => {
    setError('')
    try {
      await createUser.mutateAsync({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || null,
        password,
        role,
      })
      setFormOpen(false)
    } catch (cause) {
      setError(errorMessage(cause, id.common.saveError))
    }
  }

  const toggleActive = async (userId: string, isActive: boolean) => {
    setToggleError('')
    try {
      await updateUser.mutateAsync({ id: userId, isActive })
    } catch (cause) {
      setToggleError(errorMessage(cause, id.common.saveError))
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader title={id.staff.title} />
      {toggleError !== '' && <Text style={styles.error}>{toggleError}</Text>}
      <QueryState
        isLoading={users.isLoading}
        isError={users.isError}
        onRetry={() => users.refetch()}
        isEmpty={items.length === 0}
        emptyText={id.staff.empty}
      >
        <FlatList
          contentContainerStyle={styles.list}
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <List.Item
              title={item.id === currentUserId ? `${item.name} (${id.staff.you})` : item.name}
              description={`${item.email} · ${roleLabel(item.role)}${item.isActive ? '' : ` · ${id.common.inactive}`}`}
              onPress={item.id === currentUserId ? undefined : () => openEdit(item)}
              right={() => (
                <Switch
                  value={item.isActive}
                  disabled={item.id === currentUserId || updateUser.isPending}
                  onValueChange={(value) => toggleActive(item.id, value)}
                />
              )}
            />
          )}
          refreshControl={<RefreshControl refreshing={users.isRefetching} onRefresh={() => void users.refetch()} />}
        />
      </QueryState>
      <FAB icon="plus" style={styles.fab} onPress={openForm} />

      <FormModal
        visible={formOpen}
        title={id.staff.add}
        onDismiss={() => setFormOpen(false)}
        onSubmit={submit}
        submitting={createUser.isPending}
        submitDisabled={name.trim() === '' || email.trim() === '' || password.length < 8}
        error={error}
      >
        <TextInput label={id.staff.name} value={name} onChangeText={setName} />
        <TextInput label={id.staff.email} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <TextInput label={`${id.staff.phone} (${id.common.optional})`} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <TextInput label={id.staff.password} value={password} onChangeText={setPassword} secureTextEntry />
        <Text variant="labelLarge">{id.staff.role}</Text>
        <ChoiceChips options={roleOptions} value={role} onChange={setRole} />
      </FormModal>

      <FormModal
        visible={editing !== null}
        title={id.staff.edit}
        onDismiss={() => setEditing(null)}
        onSubmit={submitEdit}
        submitting={updateUser.isPending}
        submitDisabled={editing?.role === editRole}
        error={editError}
      >
        <Text variant="titleMedium">{editing?.name}</Text>
        <Text style={styles.muted}>{editing?.email}</Text>
        <Text variant="labelLarge">{id.staff.role}</Text>
        <ChoiceChips options={roleOptions} value={editRole} onChange={setEditRole} />
        <Text variant="bodySmall" style={styles.muted}>{id.staff.roleHint}</Text>
      </FormModal>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingBottom: 96 },
  error: { color: '#B71C1C', padding: 16 },
  muted: { color: '#666' },
  fab: { position: 'absolute', right: 16, bottom: 16 },
})
