import { isApiError } from '@/api/errors'
import type {
  ActivityNetworkRow,
  ActivitySummary,
  ActivityTeacherRow,
  WarningReason,
} from '@/api/teacherActivity.api'
import { addDaysIso, mondayOf } from '@/utils/timetable'
import { monthFull } from '@/utils/financeFormat'
import { detailedErrorMessage, errorMessage } from '@/utils/errors'

type Translate = (key: string, params?: Record<string, unknown>) => string

/** Sozlama berilmagan (yoki o'qib bo'lmagan) holatdagi standart chegara: backend standarti bilan bir xil */
export const DEFAULT_MIN_GRADED_PCT = 70

// ---- Davr ----
export type PeriodKey = 'thisWeek' | 'lastWeek' | 'month' | 'custom'
export const PERIOD_KEYS: readonly PeriodKey[] = ['thisWeek', 'lastWeek', 'month', 'custom']

export interface DateRange {
  from: string
  to: string
}

/** Tayyor davrlar: shu hafta (dushanba..bugun), o'tgan hafta (du..ya), oy (1-sana..bugun). `custom` null qaytaradi. */
export function periodRange(key: PeriodKey, today: string): DateRange | null {
  const monday = mondayOf(today)
  if (key === 'thisWeek') return { from: monday, to: today }
  if (key === 'lastWeek') return { from: addDaysIso(monday, -7), to: addDaysIso(monday, -1) }
  if (key === 'month') return { from: `${today.slice(0, 7)}-01`, to: today }
  return null
}

/** Taqqoslash uchun oldingi teng uzunlikdagi davr */
export function previousRange(r: DateRange): DateRange {
  const days =
    Math.round((Date.parse(`${r.to}T00:00:00Z`) - Date.parse(`${r.from}T00:00:00Z`)) / 86_400_000) +
    1
  return { from: addDaysIso(r.from, -days), to: addDaysIso(r.from, -1) }
}

/** Server chegarasi: ko'pi bilan 366 kun, from <= to */
export function validRange(r: DateRange): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.from) || !/^\d{4}-\d{2}-\d{2}$/.test(r.to)) return false
  if (r.from > r.to) return false
  const days = (Date.parse(`${r.to}T00:00:00Z`) - Date.parse(`${r.from}T00:00:00Z`)) / 86_400_000
  return days + 1 <= 366
}

/** "2026-12-07" -> "7-dekabr" */
export function dayMonth(date: string): string {
  return `${Number(date.slice(8, 10))}-${monthFull(date.slice(0, 7))}`
}

/** "2026-12-07","2026-12-13" -> "7–13-dekabr"; oylar farq qilsa "28-noyabr – 4-dekabr" */
export function rangeLabel(from: string, to: string): string {
  if (from === to) return dayMonth(from)
  if (from.slice(0, 7) === to.slice(0, 7))
    return `${Number(from.slice(8, 10))}–${Number(to.slice(8, 10))}-${monthFull(to.slice(0, 7))}`
  return `${dayMonth(from)} – ${dayMonth(to)}`
}

/** weekKey (dushanba) -> haftaning oralig'i */
export const weekLabel = (weekKey: string) => rangeLabel(weekKey, addDaysIso(weekKey, 6))

/** Oxirgi `n` haftaning dushanbalari (eng yangisi birinchi): o'tgan haftadan boshlab */
export function recentWeekKeys(today: string, n: number): string[] {
  const last = addDaysIso(mondayOf(today), -7)
  return Array.from({ length: n }, (_, i) => addDaysIso(last, -7 * i))
}

// ---- Holat ----
export type ActivityStatus = 'bad' | 'ok' | 'low' | 'nott'
export const STATUS_ORDER: readonly ActivityStatus[] = ['bad', 'ok', 'low', 'nott']

type StatusInput = Pick<ActivitySummary, 'noTimetable' | 'lowData' | 'gradedPct'>

/**
 * Jadvalsiz > kam ma'lumot > past (chegaradan kam) > normal.
 * Jadvalsiz va kam ma'lumotda foiz bo'yicha hukm chiqarilmaydi (ogohlantirish ham berilmaydi).
 */
export function activityStatus(s: StatusInput, minGradedPct: number): ActivityStatus {
  if (s.noTimetable) return 'nott'
  if (s.lowData || s.gradedPct === null) return 'low'
  return s.gradedPct < minGradedPct ? 'bad' : 'ok'
}

export function statusCounts(rows: StatusInput[], min: number): Record<ActivityStatus, number> {
  const out: Record<ActivityStatus, number> = { bad: 0, ok: 0, low: 0, nott: 0 }
  for (const r of rows) out[activityStatus(r, min)]++
  return out
}

/** Maktab bo'yicha umumiy foiz: faqat foiz hisoblanadigan (jadvalli) o'qituvchilar */
export function overallGradedPct(rows: ActivityTeacherRow[]): number | null {
  let planned = 0
  let graded = 0
  for (const r of rows) {
    if (r.noTimetable) continue
    planned += r.planned
    graded += r.graded
  }
  return planned > 0 ? Math.round((graded / planned) * 1000) / 10 : null
}

export function overallAttendedPct(rows: ActivityTeacherRow[]): number | null {
  let planned = 0
  let attended = 0
  for (const r of rows) {
    if (r.noTimetable || r.attended === null || r.attendedPct === null) continue
    planned += r.planned
    attended += r.attended
  }
  return planned > 0 ? Math.round((attended / planned) * 1000) / 10 : null
}

// ---- Saralash ----
export type SortKey = 'name' | 'lessons' | 'graded' | 'attended' | 'late' | 'activeDays' | 'last'
export type SortDir = 'asc' | 'desc'

const sortValue = (r: ActivityTeacherRow, k: SortKey): string | number | null => {
  switch (k) {
    case 'name':
      return r.fullName
    case 'lessons':
      return r.planned
    case 'graded':
      return r.gradedPct
    case 'attended':
      return r.attendedPct
    case 'late':
      return r.avgLateDays
    case 'activeDays':
      return r.activeDays
    default:
      return r.lastActivityAt
  }
}

/** Qiymati yo'q (null) qatorlar har doim oxirida */
export function sortTeachers(
  rows: ActivityTeacherRow[],
  key: SortKey,
  dir: SortDir,
): ActivityTeacherRow[] {
  const sign = dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const x = sortValue(a, key)
    const y = sortValue(b, key)
    if (x === null && y === null) return a.fullName.localeCompare(b.fullName, 'uz')
    if (x === null) return 1
    if (y === null) return -1
    const c =
      typeof x === 'string' && typeof y === 'string'
        ? x.localeCompare(y, 'uz')
        : Number(x) - Number(y)
    return c !== 0 ? c * sign : a.fullName.localeCompare(b.fullName, 'uz')
  })
}

// ---- Matn ----
export const pctText = (v: number | null | undefined): string =>
  v === null || v === undefined ? '—' : `${Math.round(v)}%`

export const lateText = (v: number | null | undefined, unit: string): string =>
  v === null || v === undefined ? '—' : `${String(Math.round(v * 10) / 10)} ${unit}`

/** Chiziq rangi: >= chegara yashil, aks holda ogohlantirish rangi */
export function pctTone(v: number | null, min: number): 'success' | 'danger' | 'muted' {
  if (v === null) return 'muted'
  return v >= min ? 'success' : 'danger'
}

export const REASONS: readonly WarningReason[] = ['graded', 'attendance', 'late']

// ---- Xatolar ----
/**
 * Ogohlantirish amallari uchun tushunarli xabarlar: 409 (allaqachon hal qilingan), 404 (topilmadi),
 * 403 (ruxsat yo'q). Boshqalari umumiy xabarga tushadi.
 */
export function activityErrorMessage(e: unknown, t: Translate): string {
  if (isApiError(e)) {
    if (e.code === 'CONFLICT') return t('teacherActivity.errors.conflict')
    if (e.code === 'NOT_FOUND') return t('teacherActivity.errors.notFound')
    if (e.code === 'FORBIDDEN') return t('teacherActivity.errors.forbidden')
    if (e.code === 'VALIDATION_ERROR') return detailedErrorMessage(e, t)
  }
  return errorMessage(e, t)
}

/** 409/404: ro'yxat eskirgan, qayta yuklash kerak */
export const isStaleError = (e: unknown): boolean =>
  isApiError(e) && (e.code === 'CONFLICT' || e.code === 'NOT_FOUND')

export const networkRowFlags = (r: ActivityNetworkRow) => ({
  noTimetable: r.noTimetableTeachers > 0,
  lowData: r.lowDataTeachers > 0,
})

/** Trend uchun oraliq: tanlangan davr oxiridan 8 hafta (davr uzunroq bo'lsa o'zi) */
export function trendRange(r: DateRange): DateRange {
  const from = mondayOf(addDaysIso(r.to, -7 * 7))
  return { from: from < r.from ? from : r.from, to: r.to }
}

/** Oxirgi faollik: aniq soat bo'lmasa (yozuv kuni, Toshkent 00:00) faqat sana */
export function formatLastActivity(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  const fmt = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hourCycle: 'h23', ...o }).format(
      d,
    )
  const day = fmt({ day: '2-digit', month: '2-digit' }).replace('/', '.')
  const hm = fmt({ hour: '2-digit', minute: '2-digit' })
  return hm === '00:00' ? day : `${day} ${hm}`
}
