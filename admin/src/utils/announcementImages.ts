import { isApiError } from '@/api/errors'

/** E'longa ko'pi bilan shuncha rasm (Telegram albom chegarasi, backend bilan bir xil) */
export const IMAGE_MAX_COUNT = 10
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp'

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const ALLOWED_EXT = /\.(jpe?g|png|webp)$/i

export type ImageProblem = 'type' | 'size'

/** Klientdagi oldindan tekshiruv (asl tekshiruv serverda, magic-byte bilan) */
export function validateImageFile(file: {
  name: string
  type: string
  size: number
}): ImageProblem | null {
  const typeOk = file.type ? ALLOWED_TYPES.has(file.type) : ALLOWED_EXT.test(file.name)
  if (!typeOk) return 'type'
  if (file.size > IMAGE_MAX_BYTES) return 'size'
  return null
}

export type ImageUploadErrorKind = 'badFile' | 'quota' | 'full' | 'busy' | 'other'

/** Yuklash xatosi turi: 400 noto'g'ri fayl, 429 kvota/limit, 409 joy to'lgan, 503 server band yoki disk */
export function imageUploadErrorKind(e: unknown): ImageUploadErrorKind {
  if (!isApiError(e)) return 'other'
  if (e.status === 400 || e.status === 413 || e.status === 422) return 'badFile'
  if (e.status === 429) return 'quota'
  if (e.status === 409) return 'full'
  if (e.status === 503) return 'busy'
  return 'other'
}
