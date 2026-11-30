import { attendanceApi } from '@/api/attendance.api'
import type { AttendanceRecord, AttendanceWarning } from '@/api/types'

/**
 * "Yo'q" qoidasi (backend `attendance/absence.ts` bilan bir xil). Yo'q = absent_excused |
 * absent_unexcused ('late' to'smaydi).
 *  - Fan bahosi: kunlik (lessonNo=0) yo'q yozuvi bo'lsa butun kun yopiq; dars rejimida faqat o'sha
 *    darsdagi yo'q yozuvi; lessonNo=0 baho faqat kun bo'yi yo'q bo'lsa yopiq.
 *  - Xulq bahosi: faqat kun bo'yi yo'q bo'lsa.
 * Bu faqat UI ishorasi: asosiy tekshiruv serverda (400).
 */
export type AbsenceCategory = 'absent_excused' | 'absent_unexcused'

export interface AbsenceEntry {
  daily: AbsenceCategory | null
  lessons: Map<number, AbsenceCategory>
  lessonTotal: number
}
export type AbsenceMap = Map<string, AbsenceEntry>

const isAbsent = (c: string): c is AbsenceCategory =>
  c === 'absent_excused' || c === 'absent_unexcused'
const worse = (a: AbsenceCategory | undefined, b: AbsenceCategory): AbsenceCategory =>
  a === 'absent_unexcused' || b === 'absent_unexcused' ? 'absent_unexcused' : 'absent_excused'

/** Bir sana uchun davomat yozuvlaridan o'quvchi -> yo'qlik xaritasi. */
export function buildAbsenceMap(records: AttendanceRecord[]): AbsenceMap {
  const map: AbsenceMap = new Map()
  for (const r of records) {
    let e = map.get(r.studentId)
    if (!e) {
      e = { daily: null, lessons: new Map(), lessonTotal: 0 }
      map.set(r.studentId, e)
    }
    const cat = r.status.category
    if (r.lessonNo === 0) {
      if (isAbsent(cat)) e.daily = worse(e.daily ?? undefined, cat)
    } else {
      e.lessonTotal++
      if (isAbsent(cat)) e.lessons.set(r.lessonNo, worse(e.lessons.get(r.lessonNo), cat))
    }
  }
  return map
}

/** Kun bo'yi yo'q: kunlik yozuv yoki barcha dars yozuvlari yo'q. */
export function dayAbsence(e: AbsenceEntry | undefined): AbsenceCategory | null {
  if (!e) return null
  if (e.daily) return e.daily
  if (e.lessonTotal > 0 && e.lessons.size === e.lessonTotal) {
    return [...e.lessons.values()].includes('absent_unexcused')
      ? 'absent_unexcused'
      : 'absent_excused'
  }
  return null
}

/** Fan bahosi (lessonNo) uchun yo'qlik kategoriyasi yoki null (baho qo'yish mumkin). */
export function gradeAbsence(
  e: AbsenceEntry | undefined,
  lessonNo: number,
): AbsenceCategory | null {
  if (!e) return null
  if (e.daily) return e.daily
  if (lessonNo > 0) return e.lessons.get(lessonNo) ?? null
  return dayAbsence(e)
}

/**
 * Sinfning shu sanadagi davomat yozuvlarini yuklab, yo'qlik xaritasini qaytaradi.
 * Xato bo'lsa bo'sh xarita (UI ishorasiz qoladi, server baribir to'sadi).
 */
export async function loadAbsenceMap(classId: string, date: string): Promise<AbsenceMap> {
  try {
    const records: AttendanceRecord[] = []
    for (let page = 1; page <= 10; page++) {
      const res = await attendanceApi.list({ classId, from: date, to: date, page, limit: 100 })
      records.push(...res.items)
      if (page >= (res.meta?.totalPages ?? 1)) break
    }
    return buildAbsenceMap(records)
  } catch {
    return new Map()
  }
}

type Translate = (key: string, params?: Record<string, unknown>) => string

/** Davomat ogohlantirishlarini qatorlarga aylantiradi (o'quvchi - fan (dars)). */
export function warningLines(warnings: AttendanceWarning[], t: Translate, max = 10): string[] {
  const lines = warnings.slice(0, max).map((w) => {
    if (w.kind === 'score') return t('absenceGuard.warningScore', { name: w.fullName })
    const params = { name: w.fullName, subject: w.subject ?? '', lesson: w.lessonNo }
    return t(
      w.lessonNo > 0 ? 'absenceGuard.warningGrade' : 'absenceGuard.warningGradeDaily',
      params,
    )
  })
  if (warnings.length > max) lines.push(t('absenceGuard.warningMore', { n: warnings.length - max }))
  return lines
}
