import type { ColorValue } from 'react-native'
import { Tabs } from 'expo-router'
import { Icon } from 'react-native-paper'
import { id } from '@/lib/i18n'
import { useAuthStore } from '@/store/auth'

const icon = (source: string) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    // Warna tab bar selalu string; OpaqueColorValue hanya muncul dari PlatformColor.
    return <Icon source={source} color={typeof color === 'string' ? color : undefined} size={size} />
  }

export default function TabsLayout() {
  const isOwner = useAuthStore((state) => state.user?.role === 'OWNER')
  return (
    <Tabs>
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
