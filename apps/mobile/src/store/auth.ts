import { tokenStorage } from '@/lib/tokenStorage'
import { create } from 'zustand'
import type { AuthResponse, RegisterInput } from '@laundry/shared'
import { api, setAccessToken } from '@/lib/api'

const refreshKey = 'laundry.refreshToken'

type AuthState = {
  hydrated: boolean
  user: AuthResponse['user'] | null
  restore: () => Promise<void>
  login: (email: string, password: string) => Promise<void>
  register: (input: RegisterInput) => Promise<void>
  /** Dipanggil setelah owner mengganti nama usaha, supaya tampilan langsung ikut berubah. */
  setOrganizationName: (name: string) => void
  logout: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set) => {
  const startSession = async (result: AuthResponse) => {
    setAccessToken(result.accessToken)
    await tokenStorage.set(refreshKey, result.refreshToken)
    set({ user: result.user, hydrated: true })
  }

  return {
    hydrated: false,
    user: null,
    restore: async () => {
      const refreshToken = await tokenStorage.get(refreshKey)
      if (!refreshToken) return set({ hydrated: true })
      try {
        await startSession(await api.post<AuthResponse>('/auth/refresh', { refreshToken }))
      } catch {
        await tokenStorage.remove(refreshKey)
        set({ user: null, hydrated: true })
      }
    },
    login: async (email, password) => {
      await startSession(await api.post<AuthResponse>('/auth/login', { email, password }))
    },
    register: async (input) => {
      await startSession(await api.post<AuthResponse>('/auth/register', input))
    },
    setOrganizationName: (name) =>
      set((state) =>
        state.user ? { user: { ...state.user, organization: { ...state.user.organization, name } } } : state,
      ),
    logout: async () => {
      setAccessToken(null)
      await tokenStorage.remove(refreshKey)
      set({ user: null })
    },
  }
})
