import type { ApiError } from '@/api/errors'
import { isApiError } from '@/api/errors'

type Translate = (key: string) => string

/** ApiError ni foydalanuvchiga tushunarli o'zbekcha xabarga aylantiradi. */
export function errorMessage(e: unknown, t: Translate): string {
  if (!isApiError(e)) return t('errors.unknown')
  const key = `errors.codes.${e.code}`
  const text = t(key)
  return text === key ? t('errors.unknown') : text
}

/**
 * 400/409 da serverning aniq sababini ko'rsatadi (masalan "A varianti: fayl yuklanmagan"):
 * details xabarlari (takrorsiz, 3 tagacha), bo'lmasa server xabari. Boshqa holatlarda errorMessage.
 */
export function detailedErrorMessage(e: unknown, t: Translate): string {
  if (isApiError(e) && (e.code === 'VALIDATION_ERROR' || e.code === 'CONFLICT')) {
    const list = [...new Set(e.details.map((d) => d.message).filter(Boolean))]
    if (list.length) return list.slice(0, 3).join('\n') + (list.length > 3 ? '\n…' : '')
    if (e.message && e.message !== 'Request failed' && !/^Request failed/.test(e.message))
      return e.message
  }
  return errorMessage(e, t)
}

/**
 * Serverdan kelgan details ([{path, message}]) ni forma maydonlariga bog'laydi.
 * Qaytaradi: maydonga bog'lanmagan (umumiy) xato bormi.
 */
export function applyServerErrors(
  e: unknown,
  setErrors: (errors: Record<string, string>) => void,
  knownFields: readonly string[],
): boolean {
  if (!isApiError(e) || e.details.length === 0) return false
  const mapped: Record<string, string> = {}
  for (const d of e.details) {
    const field = d.path.split('.').pop() ?? d.path
    if (knownFields.includes(field) && !mapped[field]) mapped[field] = d.message
  }
  if (Object.keys(mapped).length === 0) return false
  setErrors(mapped)
  return true
}

export interface BulkItemError {
  studentId: string
  message: string
}

/**
 * Ommaviy saqlash 400 da details [{path: 'items.<studentId>', message}] ni ro'yxatga aylantiradi
 * (masalan, yo'q o'quvchilar). `items.<id>` bo'lmagan detallar tashlanadi.
 */
export function bulkItemErrors(e: unknown): BulkItemError[] {
  if (!isApiError(e) || e.code !== 'VALIDATION_ERROR') return []
  const out: BulkItemError[] = []
  for (const d of e.details) {
    const m = /^items.([^.]+)$/.exec(d.path)
    if (m) out.push({ studentId: m[1]!, message: d.message })
  }
  return out
}

/**
 * Baho/xulq saqlash xatosi: ommaviy rad etishda server xulosasi (ro'yxat alohida blokda),
 * bitta saqlashda serverning aniq xabari (masalan, "O'quvchi bu darsda yo'q ..."), aks holda umumiy.
 */
export function saveErrorMessage(e: unknown, t: Translate): string {
  if (isApiError(e) && bulkItemErrors(e).length && e.message) return e.message
  return detailedErrorMessage(e, t)
}

export function isConflictOrValidation(e: unknown): e is ApiError {
  return isApiError(e) && (e.code === 'CONFLICT' || e.code === 'VALIDATION_ERROR')
}

/** Eksport xatosi: 403 - ruxsat yo'q; 400 - serverning aniq xabari (masalan, "Davrni qisqartiring"). */
export function exportErrorMessage(e: unknown, t: Translate): string {
  if (isApiError(e)) {
    if (e.status === 403) return t('reports.exportForbidden')
    if (e.status === 400) {
      const detail = e.details[0]?.message
      if (detail) return detail
      if (e.message && e.message !== 'Request failed') return e.message
    }
  }
  return errorMessage(e, t)
}
