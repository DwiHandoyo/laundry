import { Platform } from 'react-native'
import * as Sharing from 'expo-sharing'
import { Directory, File, Paths } from 'expo-file-system'
import { api } from './api'
import { id } from './i18n'
import { tokenStorage } from './tokenStorage'

type FileOptions = { fileName: string; mimeType: string }
type ShareOptions = FileOptions & { uti?: string; dialogTitle?: string }

/** Folder pilihan pengguna diingat, supaya simpan berikutnya cukup sekali ketuk. */
const SAVE_DIR_KEY = 'laundry.saveDirectory'

/** Unduh file dari API sebagai base64 (dengan token, termasuk refresh otomatis). */
async function fetchFile(path: string): Promise<{ dataUri: string; base64: string }> {
  const dataUri = await api.getDataUri(path)
  return { dataUri, base64: dataUri.slice(dataUri.indexOf(',') + 1) }
}

function browserDownload(dataUri: string, fileName: string) {
  const link = document.createElement('a')
  link.href = dataUri
  link.download = fileName
  link.click()
}

/** Pembatalan pemilih folder dilempar sebagai error; bedakan dari kegagalan sungguhan. */
export class SaveCancelledError extends Error {}

async function pickDirectory(): Promise<Directory> {
  try {
    return await Directory.pickDirectoryAsync()
  } catch (cause) {
    throw new SaveCancelledError(cause instanceof Error ? cause.message : String(cause))
  }
}

async function writeInto(directory: Directory, base64: string, { fileName, mimeType }: FileOptions): Promise<void> {
  // Nama yang sudah ada otomatis diberi akhiran oleh sistem (mis. "(1)"), tidak menimpa file lama.
  const file = directory.createFile(fileName, mimeType)
  await file.write(base64, { encoding: 'base64' })
}

/**
 * Simpan file langsung ke penyimpanan HP (mis. folder Download), tanpa lewat aplikasi lain.
 * Pertama kali pengguna memilih folder; folder itu dipakai lagi selanjutnya.
 * `chooseFolder` memaksa pemilih folder muncul lagi (untuk ganti lokasi).
 * Mengembalikan nama folder tujuan untuk ditampilkan ke pengguna.
 */
export async function downloadToDevice(path: string, options: FileOptions, chooseFolder = false): Promise<string> {
  const { dataUri, base64 } = await fetchFile(path)

  if (Platform.OS === 'web') {
    browserDownload(dataUri, options.fileName)
    return ''
  }

  const savedUri = chooseFolder ? null : await tokenStorage.get(SAVE_DIR_KEY)
  if (savedUri) {
    try {
      const directory = new Directory(savedUri)
      await writeInto(directory, base64, options)
      return directory.name
    } catch {
      // Izin folder lama sudah dicabut / folder dihapus — minta pilih ulang.
    }
  }

  const directory = await pickDirectory()
  await writeInto(directory, base64, options)
  await tokenStorage.set(SAVE_DIR_KEY, directory.uri)
  return directory.name
}

/** Unduh lalu buka lembar Bagikan (WhatsApp, Drive, email, …). Di web sama dengan unduh. */
export async function downloadAndShare(path: string, { fileName, mimeType, uti, dialogTitle }: ShareOptions): Promise<void> {
  const { dataUri, base64 } = await fetchFile(path)

  if (Platform.OS === 'web') {
    browserDownload(dataUri, fileName)
    return
  }

  const file = new File(Paths.cache, fileName)
  if (file.exists) file.delete()
  await file.write(base64, { encoding: 'base64' })

  if (!(await Sharing.isAvailableAsync())) throw new Error(id.invoice.shareUnavailable)
  await Sharing.shareAsync(file.uri, { mimeType, UTI: uti, dialogTitle })
}
