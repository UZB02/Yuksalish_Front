import { todayTashkent } from '@/utils/scoring'

/** Davr tanlovi: oxirgi 30 / 90 kun, o'quv yili, ixtiyoriy */
export type ReportPeriodKey = '30' | '90' | 'year' | 'custom'
export const MAX_REPORT_DAYS = 731

const DAY = 86_400_000
const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`)
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(toMs(d))

export function addDays(date: string, n: number): string {
  return new Date(toMs(date) + n * DAY).toISOString().slice(0, 10)
}

export interface PeriodInput {
  key: ReportPeriodKey
  customFrom: string
  customTo: string
  /** O'quv yili chegaralari (tanlangan yoki faol yil) */
  year?: { startDate: string; endDate: string } | null
  today?: string
}
export type PeriodResult =
  | { ok: true; from: string; to: string }
  | { ok: false; error: 'required' | 'order' | 'tooLong' | 'noYear' }

/** Davrni `from/to` ga aylantiradi (ikkalasi ham kiradi). Noto'g'ri bo'lsa so'rov yuborilmaydi. */
export function resolvePeriod(p: PeriodInput): PeriodResult {
  const today = p.today ?? todayTashkent()
  let from: string
  let to: string
  if (p.key === '30' || p.key === '90') {
    to = today
    from = addDays(today, -(Number(p.key) - 1))
  } else if (p.key === 'year') {
    if (!p.year) return { ok: false, error: 'noYear' }
    from = p.year.startDate.slice(0, 10)
    to = p.year.endDate.slice(0, 10)
  } else {
    from = p.customFrom
    to = p.customTo
    if (!isDate(from) || !isDate(to)) return { ok: false, error: 'required' }
  }
  if (from > to) return { ok: false, error: 'order' }
  if ((toMs(to) - toMs(from)) / DAY >= MAX_REPORT_DAYS) return { ok: false, error: 'tooLong' }
  return { ok: true, from, to }
}

/** Foiz: null -> tire */
export function pctText(v: number | null | undefined): string {
  return v === null || v === undefined ? '—' : `${String(v).replace('.', ',')}%`
}

/** Bir kasrgacha son: 3.5 -> "3,5" */
export function num1(v: number): string {
  return String(Math.round(v * 10) / 10).replace('.', ',')
}

/** Progress chizig'i rangi: >=100 yashil, >=60 indigo, aks holda amber */
export function fulfilmentTone(v: number | null): string {
  if (v === null) return 'bg-border'
  if (v >= 100) return 'bg-success'
  if (v >= 60) return 'bg-primary-600'
  return 'bg-warning'
}
export const barWidth = (v: number | null | undefined) => `${Math.max(0, Math.min(100, v ?? 0))}%`
