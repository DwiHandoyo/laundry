import { PropsWithChildren, useEffect } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { useSegments, useRouter } from 'expo-router'
import { useAuthStore } from '@/store/auth'

export function AuthGate({ children }: PropsWithChildren) {
  const router = useRouter()
  const segments = useSegments()
  const { hydrated, user, restore } = useAuthStore()

  useEffect(() => { void restore() }, [restore])

  useEffect(() => {
    if (!hydrated) return
    // Layar yang boleh dibuka tanpa sesi.
    const inPublic = segments[0] === 'login' || segments[0] === 'register'
    if (!user && !inPublic) router.replace('/login')
    if (user && inPublic) router.replace('/(tabs)')
  }, [hydrated, router, segments, user])

  if (!hydrated) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator /></View>
  return children
}
