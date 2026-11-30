import type { ColorValue } from 'react-native'
import { Redirect, Tabs } from 'expo-router'
import { Icon, useTheme } from 'react-native-paper'
import { id } from '@/lib/i18n'
import { useAuthStore } from '@/store/auth'

const icon = (source: string) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    // Warna tab bar selalu string; OpaqueColorValue hanya muncul dari PlatformColor.
    return <Icon source={source} color={typeof color === 'string' ? color : undefined} size={size} />
  }

export default function TabsLayout() {
  const theme = useTheme()
  const user = useAuthStore((state) => state.user)
  // Tanpa sesi, layar tab tidak dirender sama sekali — mencegah request data tanpa token
  // dalam jeda sebelum AuthGate mengalihkan ke layar Masuk.
  if (!user) return <Redirect href="/login" />

  const isOwner = user.role === 'OWNER'
  return (
    <Tabs screenOptions={{ sceneStyle: { backgroundColor: theme.colors.background } }}>
      <Tabs.Screen name="index" options={{ title: id.tabs.home, tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="orders" options={{ title: id.tabs.orders, tabBarIcon: icon('clipboard-list-outline') }} />
      <Tabs.Screen name="customers" options={{ title: id.tabs.customers, tabBarIcon: icon('account-multiple-outline') }} />
      <Tabs.Screen
        name="services"
        options={{ title: id.tabs.services, tabBarIcon: icon('tag-outline'), href: isOwner ? undefined : null }}
      />
      <Tabs.Screen name="profile" options={{ title: id.tabs.profile, tabBarIcon: icon('account-circle-outline') }} />
    </Tabs>
  )
}
