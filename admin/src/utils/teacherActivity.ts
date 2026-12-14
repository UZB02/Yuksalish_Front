import { isApiError } from '@/api/errors'
import type {
  ActivityNetworkRow,
  HeatmapCell,
  HeatmapTeacher,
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

/**
 * Teng qiymatda: foiz bo'yicha saralashda oxirgi faolligi eskisi oldin (hech qachon faol bo'lmagan
 * eng eskisi), qolganda ism bo'yicha.
 */
function tieBreak(a: ActivityTeacherRow, b: ActivityTeacherRow, key: SortKey): number {
  if (key === 'graded') {
    const x = a.lastActivityAt ? Date.parse(a.lastActivityAt) : -Infinity
    const y = b.lastActivityAt ? Date.parse(b.lastActivityAt) : -Infinity
    if (x !== y) return x < y ? -1 : 1
  }
  return a.fullName.localeCompare(b.fullName, 'uz')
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
    if (x === null && y === null) return tieBreak(a, b, key)
    if (x === null) return 1
    if (y === null) return -1
    const c =
      typeof x === 'string' && typeof y === 'string'
        ? x.localeCompare(y, 'uz')
        : Number(x) - Number(y)
    return c !== 0 ? c * sign : tieBreak(a, b, key)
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

// ---- 4 guruhli taqsimot (v2) ----
/** unused: baho umuman yo'q; low: 1..49%; mid: 50..chegara-1; good: chegara va undan yuqori */
export type ActivityGroup = 'unused' | 'low' | 'mid' | 'good'
/** Chiziqdan tashqari: kam ma'lumot va jadvalsiz */
export type ActivityExtra = 'lowData' | 'nott'
export type ActivityBucket = ActivityGroup | ActivityExtra
export const GROUP_ORDER: readonly ActivityGroup[] = ['unused', 'low', 'mid', 'good']
export const BUCKET_ORDER: readonly ActivityBucket[] = [...GROUP_ORDER, 'lowData', 'nott']

export interface GroupInput {
  planned: number
  graded: number
  gradedPct: number | null
  noTimetable?: boolean
  lowData?: boolean
}

/**
 * Jadvalsiz (yoki darsi yo'q) > kam ma'lumot > foydalanmayapti (darsi bor, bahosi 0) > past > o'rtacha > yaxshi.
 * 50% dan past, lekin chegaradan yuqori bo'lmagan foiz "past" (chegara 50 dan kichik bo'lsa ham mantiq saqlanadi).
 */
export function activityGroup(s: GroupInput, minGradedPct: number): ActivityBucket {
  if (s.noTimetable || s.planned <= 0) return 'nott'
  if (s.lowData) return 'lowData'
  if (s.graded <= 0) return 'unused'
  const pct = s.gradedPct ?? (s.graded / s.planned) * 100
  if (pct >= minGradedPct) return 'good'
  return pct >= 50 ? 'mid' : 'low'
}

export function groupCounts(rows: GroupInput[], min: number): Record<ActivityBucket, number> {
  const out: Record<ActivityBucket, number> = {
    unused: 0,
    low: 0,
    mid: 0,
    good: 0,
    lowData: 0,
    nott: 0,
  }
  for (const r of rows) out[activityGroup(r, min)]++
  return out
}

/** Kunlar farqi: `today` (YYYY-MM-DD, Toshkent) va oxirgi faollik sanasi (Toshkent kuni) orasida */
export function lastActivityDaysAgo(
  value: string | null | undefined,
  today: string,
): number | null {
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return null
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tashkent',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
  const diff = Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000,
  )
  return Math.max(0, diff)
}

/** 7 va undan ko'p kun — "eskirgan" (qizil) */
export const STALE_DAYS = 7

// ---- Issiqlik xaritasi ----
export const WEEK_OPTIONS = [8, 12, 16] as const
export type HeatSort = 'last' | 'trend' | 'name'

/** Katak foizi yoki null (dars yo'q) */
export const cellPct = (c: HeatmapCell | undefined): number | null =>
  !c || c.planned <= 0 ? null : c.gradedPct

/** Oxirgi hafta va 4 hafta oldingi farq (punkt); ikkalasida ham foiz bo'lmasa null */
export function weekTrend(weeks: HeatmapCell[]): number | null {
  const n = weeks.length
  if (n < 5) return null
  const a = cellPct(weeks[n - 1])
  const b = cellPct(weeks[n - 5])
  return a === null || b === null ? null : Math.round((a - b) * 10) / 10
}

export type TrendSign = 'up' | 'down' | 'flat'
export const trendSign = (d: number): TrendSign => (d > 5 ? 'up' : d < -5 ? 'down' : 'flat')

/** Rang pog'onasi (0 eng yomon .. 4 eng yaxshi): <25, <50, <chegara, <90, 90+ */
export function heatBin(pct: number, threshold: number): 0 | 1 | 2 | 3 | 4 {
  if (pct < 25) return 0
  if (pct < 50) return 1
  if (pct < threshold) return 2
  return pct >= 90 ? 4 : 3
}

export interface HeatGroup {
  group: ActivityBucket
  teachers: HeatmapTeacher[]
}

/** O'qituvchilarni davr yig'indisi bo'yicha 4 guruhga (+ dars yo'qlar) bo'lib, saralaydi; bo'sh guruhlar tushiladi */
export function groupHeatTeachers(
  teachers: HeatmapTeacher[],
  threshold: number,
  sort: HeatSort,
): HeatGroup[] {
  const by = new Map<ActivityBucket, HeatmapTeacher[]>()
  for (const t of teachers) {
    const g = activityGroup(t.total, threshold)
    const arr = by.get(g) ?? []
    arr.push(t)
    by.set(g, arr)
  }
  const nameCmp = (a: HeatmapTeacher, b: HeatmapTeacher) =>
    a.fullName.localeCompare(b.fullName, 'uz')
  const key = (t: HeatmapTeacher): number | null =>
    sort === 'trend' ? weekTrend(t.weeks) : cellPct(t.weeks[t.weeks.length - 1])
  const cmp = (a: HeatmapTeacher, b: HeatmapTeacher) => {
    if (sort === 'name') return nameCmp(a, b)
    const x = key(a)
    const y = key(b)
    if (x === null && y === null) return nameCmp(a, b)
    if (x === null) return 1
    if (y === null) return -1
    return x !== y ? x - y : nameCmp(a, b)
  }
  return BUCKET_ORDER.filter((g) => g !== 'lowData' && by.has(g)).map((group) => ({
    group,
    teachers: [...(by.get(group) ?? [])].sort(cmp),
  }))
}
