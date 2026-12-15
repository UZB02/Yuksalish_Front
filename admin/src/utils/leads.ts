import { isApiError } from '@/api/errors'
import type { LeadStage, LeadTaskType } from '@/api/leads.api'
import { detailedErrorMessage } from '@/utils/errors'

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

// ---------- L2: hujjatlar, suhbat, imtihon natijasi ----------

type DocStatus = 'pending' | 'received' | 'not_needed'

/**
 * Hujjatlar xulosasi (backend `documentsSummary` bilan bir xil): "kerak emas" belgilanganlar jamidan
 * chiqariladi; faqat sozlamadagi hujjatlar sanaladi.
 */
export function documentsSummary(
  defs: { key: string }[],
  docs: { key: string; status: DocStatus }[],
): { received: number; total: number } {
  const keys = new Set(defs.map((d) => d.key))
  const notNeeded = new Set(docs.filter((d) => d.status === 'not_needed').map((d) => d.key))
  return {
    received: docs.filter((d) => d.status === 'received' && keys.has(d.key)).length,
    total: defs.filter((d) => !notNeeded.has(d.key)).length,
  }
}

export const statusOfDoc = (docs: { key: string; status: DocStatus }[], key: string): DocStatus =>
  docs.find((d) => d.key === key)?.status ?? 'pending'

export type InterviewIssue = 'none' | 'incomplete' | 'range'

/**
 * Suhbat baholari: har mezonga 1..5 butun ball kerak (maket: "22 / 25"). `none` - hech narsa
 * baholanmagan, `incomplete` - ba'zi mezonlar baholanmagan, `range` - ball 1..5 emas.
 */
export function validateInterview(
  criteria: { key: string }[],
  scores: Record<string, number | null | undefined>,
): InterviewIssue | null {
  const values = criteria.map((c) => scores[c.key])
  if (values.every((v) => v === null || v === undefined)) return 'none'
  if (
    values.some((v) => v !== null && v !== undefined && (!Number.isInteger(v) || v < 1 || v > 5))
  ) {
    return 'range'
  }
  if (values.some((v) => v === null || v === undefined)) return 'incomplete'
  return null
}

/** Imtihon natijasi foizi (butun son); maxScore 0 bo'lsa null */
export function assessmentPercent(a: { score: number; maxScore: number }): number | null {
  return a.maxScore > 0 ? Math.round((a.score / a.maxScore) * 100) : null
}

/** Server "Ma'lumot tozalangan" (409) deb javob berdimi */
export function isPurgedConflict(e: unknown): boolean {
  return isApiError(e) && e.status === 409 && /tozalangan/i.test(e.message)
}

/** Lid amalidagi xato matni: tozalangan lid (409) uchun tushunarli xabar, qolgani umumiy qoida bo'yicha */
export function leadErrorMessage(e: unknown, t: (key: string) => string): string {
  return isPurgedConflict(e) ? t('leads.purge.locked') : detailedErrorMessage(e, t)
}
