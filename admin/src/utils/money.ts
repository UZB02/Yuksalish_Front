/** Pul yordamchilari (admin). Qoida: pul = BUTUN SO'M (number), float hech qayerda yo'q. */

/** Bitta to'lov/qaytarish uchun yuqori chegara (backend `cashAmount` bilan bir xil) */
export const MAX_PAYMENT_SOM = 100_000_000
/** Number xavfsiz butun oralig'idan chiqmaslik uchun kiritiladigan raqamlar soni chegarasi */
export const MAX_DIGITS = 15

/** "3500000" -> "3 500 000" (oddiy bo'shliq: kiritish maydoni uchun) */
export function groupDigits(digits: string, sep = ' '): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, sep)
}

/** Ko'rsatish: 3500000 -> "3 500 000" (qat'iy bo'shliq: qatorga bo'linmaydi), manfiy: "−350 000" */
export function formatSom(n: number): string {
  if (!Number.isFinite(n)) return ''
  const neg = n < 0
  const s = groupDigits(String(Math.abs(Math.trunc(n))), ' ')
  return neg ? `−${s}` : s
}

/** Ishorali: +3 500 000 / −350 000 / 0 */
export function formatSignedSom(n: number): string {
  if (n === 0) return '0'
  return n > 0 ? `+${formatSom(n)}` : formatSom(n)
}

export type PasteIssue = 'negative' | 'fraction' | 'empty'
export interface PasteResult {
  /** Faqat raqamlar (bosh nollarsiz emas: chaqiruvchi normallashtiradi) */
  digits: string
  issue: PasteIssue | null
}

/**
 * Joylangan matnni tozalaydi: "3.500.000", "3,500,000 so'm", "3 500 000". Ajratgichlar va yozuvlar
 * tashlanadi. Pulni jimgina o'zgartirmaslik uchun: manfiy belgi yoki 0 dan farqli kasr ("3500.50")
 * — RAD (issue), ".00" kabi nol kasr tashlanadi.
 */
export function parsePastedSom(text: string): PasteResult {
  const raw = text.trim()
  if (!raw) return { digits: '', issue: 'empty' }
  if (/^[-−–—]/.test(raw) || /\(\s*\d/.test(raw)) return { digits: '', issue: 'negative' }
  // so'm/sum/uzs/сум yozuvlarini olib tashlaymiz
  const noUnit = raw.replace(/(so['’ʻ`]?m|sum|uzs|сум)\.?/gi, '').trim()
  const frac = /[.,](\d{1,2})$/.exec(noUnit)
  let body = noUnit
  if (frac) {
    // "3.500" uchta raqam = mingliklar ajratgichi; 1-2 raqam = kasr
    if (/[1-9]/.test(frac[1]!)) return { digits: '', issue: 'fraction' }
    body = noUnit.slice(0, frac.index)
  }
  const digits = body.replace(/\D/g, '')
  return digits ? { digits, issue: null } : { digits: '', issue: 'empty' }
}

/** Bosh nollarni olib tashlaydi ("007" -> "7", "000" -> "0"), uzunlikni MAX_DIGITS bilan cheklaydi */
export function normalizeDigits(digits: string): string {
  const d = digits.replace(/^0+(?=\d)/, '')
  return d.slice(0, MAX_DIGITS)
}

export type SomError = 'min' | 'max' | 'int'

/** null = to'g'ri. Summa 1..max butun son bo'lishi kerak */
export function validateSom(v: number | null, max = MAX_PAYMENT_SOM, min = 1): SomError | null {
  if (v === null || !Number.isInteger(v)) return 'int'
  if (v < min) return 'min'
  if (v > max) return 'max'
  return null
}
