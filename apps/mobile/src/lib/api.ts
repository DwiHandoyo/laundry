import { tokenStorage } from './tokenStorage'

const baseUrl = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'

let accessToken: string | null = null
let refreshInFlight: Promise<string> | null = null
export const setAccessToken = (token: string | null) => { accessToken = token }

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message)
  }
}

type ErrorBody = { message?: string; code?: string; details?: Record<string, unknown> }

type BodyKind = 'json' | 'dataUri'

/** Ubah respons gambar menjadi data URI, supaya bisa dipakai <Image> di HP maupun web. */
function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

async function rawRequest<T>(
  path: string,
  init: RequestInit = {},
  kind: BodyKind = 'json',
): Promise<{ response: Response; body: T | null }> {
  // FormData: biarkan fetch mengisi Content-Type multipart beserta boundary-nya sendiri.
  const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...init.headers,
    },
  })
  if (kind === 'dataUri' && response.ok) {
    return { response, body: (await blobToDataUri(await response.blob())) as T }
  }
  const body = await response.json().catch(() => null)
  return { response, body }
}

async function refreshAccessToken(): Promise<string> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const refreshToken = await tokenStorage.get('laundry.refreshToken')
      if (!refreshToken) throw new Error('Sesi berakhir. Silakan masuk kembali.')
      const result = await rawRequest<{ accessToken: string; refreshToken: string }>('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      })
      if (!result.response.ok || !result.body) throw new Error('Sesi berakhir. Silakan masuk kembali.')
      await tokenStorage.set('laundry.refreshToken', result.body.refreshToken)
      setAccessToken(result.body.accessToken)
      return result.body.accessToken
    })().finally(() => { refreshInFlight = null })
  }
  return refreshInFlight
}

export async function request<T>(
  path: string,
  init: RequestInit = {},
  retry = true,
  kind: BodyKind = 'json',
): Promise<T> {
  const { response, body } = await rawRequest<T>(path, init, kind).catch((cause: unknown) => {
    // Pesan untuk pengguna sengaja umum, tapi error aslinya bisa saja bukan soal jaringan
    // (mis. body FormData yang tidak didukung) — tampilkan di log Metro saat pengembangan.
    if (__DEV__) console.warn(`[api] ${init.method ?? 'GET'} ${path} gagal sebelum mendapat respons:`, cause)
    throw new ApiError('Tidak dapat terhubung ke server. Periksa koneksi internet.', 0)
  })
  const error = body as ErrorBody | null
  if (response.status === 401 && retry && error?.code === 'TOKEN_EXPIRED') {
    await refreshAccessToken()
    return request<T>(path, init, false, kind)
  }
  if (!response.ok) {
    throw new ApiError(error?.message ?? 'Permintaan gagal.', response.status, error?.code, error?.details)
  }
  return body as T
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) => request<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) => request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: <T = void>(path: string) => request<T>(path, { method: 'DELETE' }),
  /** Kirim multipart/form-data (mis. unggah logo). */
  upload: <T>(path: string, form: FormData, method: 'POST' | 'PUT' = 'PUT') =>
    request<T>(path, { method, body: form }),
  /** Ambil gambar terautentikasi sebagai data URI. */
  getDataUri: (path: string) => request<string>(path, {}, true, 'dataUri'),
}

export function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

/** Susun query string dari objek, melewatkan nilai kosong. */
export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const parts = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
  return parts.length ? `?${parts.join('&')}` : ''
}
