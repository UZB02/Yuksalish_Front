import type { ParentLinkSource, ParentLinkStatus, ParentRelation } from '@/api/types'

/** Ota-ona kabineti manzili (taklif varag'ida chop etiladi) */
export const PARENT_PORTAL_HOST = 'parents.yuksalish-edu.uz'

export const PARENT_RELATIONS: readonly ParentRelation[] = ['father', 'mother', 'guardian', 'other']
export const PARENT_STATUSES: readonly ParentLinkStatus[] = ['pending', 'active', 'blocked']
export const PARENT_SOURCES: readonly ParentLinkSource[] = [
  'admin',
  'import',
  'phone_match',
  'invite_code',
]

type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'info' | 'primary'

export function statusTone(status: ParentLinkStatus): Tone {
  if (status === 'active') return 'success'
  if (status === 'blocked') return 'danger'
  return 'warning'
}

/** `+998901234567` -> `+998 90 123 45 67` (boshqa ko'rinish o'zgarmaydi) */
export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return ''
  const m = /^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(phone)
  return m ? `+998 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : phone
}

/**
 * Telefon raqami shakli (yengil tekshiruv, aniq normallashtirishni server qiladi):
 * 9 raqam (90 123 45 67), 12 raqam (998...) yoki 10 raqam (0 bilan boshlangan).
 */
export function isPhoneLike(raw: string): boolean {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 9) return true
  if (digits.length === 10 && digits.startsWith('0')) return true
  return digits.length === 12 && digits.startsWith('998')
}

/** Taklif kodini almashish buferiga nusxalaydi; bajarilmasa false */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/**
 * Taklif varag'ini chop etadi: faqat `.invite-print-root` ko'rinadi (tailwind.css, `printing-invites`).
 * `afterprint` da belgi olib tashlanadi.
 */
export function printInviteSheet(): void {
  const cls = 'printing-invites'
  document.body.classList.add(cls)
  const done = () => {
    document.body.classList.remove(cls)
    window.removeEventListener('afterprint', done)
  }
  window.addEventListener('afterprint', done)
  window.print()
}

/** Telefon maskasi: har qanday kirishdan `+998 90 123 45 67` ko'rinishi (bo'sh kirish - bo'sh) */
export function maskPhoneInput(raw: string): string {
  let digits = raw.replace(/\D/g, '')
  if (digits.startsWith('998')) digits = digits.slice(3)
  digits = digits.slice(0, 9)
  if (!digits) return ''
  const parts = [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 7), digits.slice(7, 9)]
  return `+998 ${parts.filter(Boolean).join(' ')}`
}

/** To'liq (9 raqamli) maskalangan raqam -> `+998901234567`; to'liq bo'lmasa null */
export function toE164Phone(masked: string): string | null {
  const digits = masked.replace(/\D/g, '')
  const local = digits.startsWith('998') ? digits.slice(3) : digits
  return local.length === 9 ? `+998${local}` : null
}
