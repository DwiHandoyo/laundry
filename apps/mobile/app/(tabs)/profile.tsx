import { StyleSheet, View } from 'react-native'
import { Button, Divider, Text } from 'react-native-paper'
import { useRouter } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/store/auth'
import { id } from '@/lib/i18n'

export default function ProfileScreen() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { user, logout } = useAuthStore()

  const signOut = async () => {
    await logout()
    queryClient.clear()
    router.replace('/login')
  }

  return (
    <View style={styles.container}>
      <Text variant="headlineSmall">{user?.name}</Text>
      <Text>{user?.email}</Text>
      <Text>{user?.role === 'OWNER' ? id.roles.owner : id.roles.staff} · {user?.organization.name}</Text>
      <Divider />
      <Button mode="outlined" icon="store-outline" onPress={() => router.push('/organization')}>
        {id.profile.organization}
      </Button>
      <Button mode="outlined" icon="cash-minus" onPress={() => router.push('/expenses')}>{id.expenses.manage}</Button>
      {user?.role === 'OWNER' && (
        <>
          <Button mode="outlined" icon="chart-line" onPress={() => router.push('/profit')}>{id.profit.manage}</Button>
          <Button mode="outlined" icon="table" onPress={() => router.push('/cashbook')}>{id.cashbook.manage}</Button>
          <Button mode="outlined" icon="account-hard-hat-outline" onPress={() => router.push('/labor-rates')}>{id.labor.manage}</Button>
          <Button mode="outlined" icon="account-cog-outline" onPress={() => router.push('/staff')}>{id.staff.manage}</Button>
        </>
      )}
      <Button mode="contained-tonal" icon="logout" onPress={signOut}>{id.auth.logout}</Button>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, gap: 12 },
})
