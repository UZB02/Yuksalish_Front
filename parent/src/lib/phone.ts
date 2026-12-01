/** Telefon: ekranda `+998` qo'zg'almas, foydalanuvchi 9 raqam kiritadi (XX XXX XX XX) */
export function onlyLocalDigits(raw: string): string {
  let d = raw.replace(/\D/g, '')
  if (d.startsWith('998') && d.length > 9) d = d.slice(3)
  return d.slice(0, 9)
}

/** 9 raqamni `90 123 45 67` ko'rinishiga keltiradi */
export function maskPhone(raw: string): string {
  const d = onlyLocalDigits(raw)
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean)
  return parts.join(' ')
}

export const isPhoneComplete = (raw: string) => onlyLocalDigits(raw).length === 9
export const toApiPhone = (raw: string) => `+998${onlyLocalDigits(raw)}`

/** `+998901234567` -> `+998 90 123 45 67` */
export function showPhone(p: string): string {
  const d = p.replace(/\D/g, '')
  if (d.length !== 12) return p
  return `+998 ${maskPhone(d.slice(3))}`
}
