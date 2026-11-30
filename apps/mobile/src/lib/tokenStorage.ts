import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'

/**
 * Penyimpanan refresh token. Di HP memakai SecureStore (Keychain/Keystore).
 * expo-secure-store tidak punya implementasi web, jadi versi web (dipakai untuk
 * pratinjau di laptop) jatuh ke localStorage.
 */
const isWeb = Platform.OS === 'web'

export const tokenStorage = {
  get: (key: string): Promise<string | null> =>
    isWeb ? Promise.resolve(globalThis.localStorage?.getItem(key) ?? null) : SecureStore.getItemAsync(key),
  set: async (key: string, value: string): Promise<void> => {
    if (isWeb) globalThis.localStorage?.setItem(key, value)
    else await SecureStore.setItemAsync(key, value)
  },
  remove: async (key: string): Promise<void> => {
    if (isWeb) globalThis.localStorage?.removeItem(key)
    else await SecureStore.deleteItemAsync(key)
  },
}
