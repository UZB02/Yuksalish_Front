import { isApiError } from '@/api/errors'
import { errorMessage } from '@/utils/errors'

type Translate = (key: string) => string

const GENERIC = /^Request failed/

/**
 * Moliya xatosi: 400/403/409/503 da serverning AYNAN o'z xabari (masalan, "Faqat shu kuni storno
 * qila olasiz", "Moliya o'chirilgan"), qolganida umumiy tarjima. Tarmoq xatosi alohida matn.
 */
export function financeErrorMessage(e: unknown, t: Translate): string {
  if (isApiError(e) && [400, 403, 409, 422, 503].includes(e.status)) {
    const msg = e.message?.trim()
    if (msg && !GENERIC.test(msg)) {
      const detail = e.details.map((d) => d.message).filter(Boolean)
      // 400 da maydon xabarlari ham foydali; 409/403 da asosiy xabar yetarli
      return e.status === 400 && detail.length ? [...new Set(detail)].slice(0, 3).join('\n') : msg
    }
  }
  return errorMessage(e, t)
}

/** Qayta yuborish SHU kalit bilan xavfsiz: tarmoq uzilishi, timeout yoki 5xx (natija noma'lum) */
export function isRetryableError(e: unknown): boolean {
  if (!isApiError(e)) return false
  return e.code === 'NETWORK' || e.status === 0 || e.status >= 500
}

/** 409 PROBABLE_DUPLICATE tafsilotlari (entryId, receiptNo, createdAt) */
export function duplicateInfo(e: unknown): {
  entryId: string
  receiptNo: string
  createdAt: string
} | null {
  if (!isApiError(e) || e.code !== 'PROBABLE_DUPLICATE') return null
  const pick = (p: string) => e.details.find((d) => d.path === p)?.message ?? ''
  return { entryId: pick('entryId'), receiptNo: pick('receiptNo'), createdAt: pick('createdAt') }
}
