import type { LeadStage, LeadTaskType } from '@/api/leads.api'

const p2 = (n: number) => String(n).padStart(2, '0')

const MONTHS_SHORT = [
  'yan',
  'fev',
  'mar',
  'apr',
  'may',
  'iyn',
  'iyl',
  'avg',
  'sen',
  'okt',
  'noy',
  'dek',
]

/** Bosqich -> ustun/belgi rangi (faqat mavjud tokenlar) */
export const STAGE_TONE: Record<
  LeadStage,
  'neutral' | 'primary' | 'info' | 'warning' | 'success' | 'danger'
> = {
  new: 'neutral',
  contacted: 'info',
  visit: 'primary',
  assessment: 'warning',
  offer: 'primary',
  won: 'success',
  lost: 'danger',
}

/** Vazifa turi -> belgi (emoji o'rniga qisqa matn ikonka lucide'da ko'rsatiladi) */
export const TASK_ICON_KEY: Record<LeadTaskType, string> = {
  call: 'Phone',
  meeting: 'Handshake',
  trial: 'GraduationCap',
  test: 'ClipboardCheck',
  documents: 'FileText',
  other: 'ListTodo',
}

/** `datetime-local` qiymati (2026-12-20T16:00) -> ISO (offset bilan) */
export function localToIso(value: string): string {
  return new Date(value).toISOString()
}

/** ISO -> `datetime-local` qiymati (brauzer mintaqasida) */
export function isoToLocal(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`
}

/** Bugundan `days` kun keyingi sananing `hour:00` vaqti, `datetime-local` formatida */
export function localAt(now: Date, days: number, hour: number, minute = 0): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, minute)
  return isoToLocal(d.toISOString())
}

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

export interface DueInfo {
  kind: 'none' | 'overdue' | 'today' | 'tomorrow' | 'later'
  /** Qisqa matn: "kecha", "bugun 17:00", "ertaga", "25-dek"; `none` da bo'sh */
  text: string
  /** Muddati o'tganmi (vaqt o'tgan) */
  overdue: boolean
}

/**
 * Keyingi harakat muddati. Vaqt o'tgan bo'lsa `overdue` (bugun bo'lsa ham). Matn kalitlari
 * i18n dan chaqiruvchi tomonidan beriladi (`words`), shunda util tilga bog'lanmaydi.
 */
export function dueInfo(
  iso: string | null | undefined,
  now: Date,
  words: { yesterday: string; today: string; tomorrow: string },
): DueInfo {
  if (!iso) return { kind: 'none', text: '', overdue: false }
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return { kind: 'none', text: '', overdue: false }
  const overdue = d.getTime() < now.getTime()
  const diff = Math.round((dayStart(d) - dayStart(now)) / 86_400_000)
  const hhmm = `${p2(d.getHours())}:${p2(d.getMinutes())}`
  if (diff === 0) {
    return { kind: overdue ? 'overdue' : 'today', text: `${words.today} ${hhmm}`, overdue }
  }
  if (diff === 1) return { kind: 'tomorrow', text: words.tomorrow, overdue: false }
  if (diff === -1) return { kind: 'overdue', text: words.yesterday, overdue: true }
  const text = `${d.getDate()}-${MONTHS_SHORT[d.getMonth()]}`
  return { kind: overdue ? 'overdue' : 'later', text, overdue }
}

/** Vaqt: 16:00 */
export function timeOf(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${p2(d.getHours())}:${p2(d.getMinutes())}`
}

/** Sana-vaqt: 19-dek 10:12 */
export function shortDateTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getDate()}-${MONTHS_SHORT[d.getMonth()]} ${p2(d.getHours())}:${p2(d.getMinutes())}`
}

/** Ochiq (faol) bosqichmi: won/lost yopiq */
export const isOpenStage = (s: LeadStage) => s !== 'won' && s !== 'lost'

/** Telefon: backenddan qanday kelsa shunday (maska backendda). Tugma uchun tel: havola raqamlari */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`

/** Mavjud (yaqinda) ochiq vazifa yo'q ochiq lid: "vazifa yo'q" ogohlantirishi */
export const hasNoTask = (c: { stage: LeadStage; tasks: { open: number } }) =>
  isOpenStage(c.stage) && c.tasks.open === 0

/** "Keyingi yilga" kabi sabab: eslatma sanasi so'raladi (sabablar maktab sozlamasida tahrirlanadi) */
export const isNextYearReason = (reason: string) => /^keyingi\s+yil/i.test(reason.trim())

/** Bugundan `days` kun keyingi sana (`YYYY-MM-DD`, brauzer mintaqasida) */
export function plusDaysDate(now: Date, days: number): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days)
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
}
