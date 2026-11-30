import { Appbar } from 'react-native-paper'
import { useRouter } from 'expo-router'

type Props = { title: string }

export function ScreenHeader({ title }: Props) {
  const router = useRouter()
  return (
    <Appbar.Header>
      <Appbar.BackAction onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))} />
      <Appbar.Content title={title} />
    </Appbar.Header>
  )
}
