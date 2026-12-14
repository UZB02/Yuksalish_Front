import { downloadFile } from './download'
import { clean, deleteData, getData, sendData } from './http'

/**
 * O'qituvchilar faolligi (/api/v1/teacher-activity). Javob shakllari backend
 * `teacher-activity/*.service.ts` dan olingan. Sanalar `YYYY-MM-DD` (Asia/Tashkent), vaqtlar ISO.
 * Asosiy ko'rsatkich: "Baho qo'yilgan darslar" = jadvaldagi darslarning nechtasida kamida 1 ta baho bor.
 */
export interface ActivityRange {
  from?: string
  to?: string
}
export interface ActivityTeachersParams extends ActivityRange {
  subjectId?: string
  classId?: string
  /** false = nofaol o'qituvchilar yashiriladi (backend standarti: true) */
  includeInactive?: boolean
}

export interface LateBuckets {
  d0: number
  d1: number
  d2_3: number
  d4p: number
}

export interface ActivityLastRun {
  kind: string
  from: string
  to: string
  startedAt: string
  finishedAt: string | null
  schools: number
  errors: number
}

/** Bitta o'qituvchi (yoki bitta o'qituvchining davri) yig'ma raqamlari */
export interface ActivitySummary {
  planned: number
  graded: number
  gradedPct: number | null
  gradedByOthers: number
  /** null = davomat dars bo'yicha o'lchanmaydi (`daily` rejim) */
  attended: number | null
  attendedPct: number | null
  attendedByOthers: number
  gradesCount: number
  lateBuckets: LateBuckets
  avgLateDays: number | null
  unplannedGrades: number
  activeDays: number
  /** jadvalsiz: foiz hisoblanmaydi */
  noTimetable: boolean
  /** kam ma'lumot: haftada 4 darsdan kam */
  lowData: boolean
  /** backdate oynasidagi (hali yakunlanmagan) kunlar soni */
  pendingDays: number
}

export interface ActivityTeacherRow extends ActivitySummary {
  teacherId: string
  fullName: string
  isActive: boolean
  lastActivityAt: string | null
  lastWriteDate: string | null
  /** fan nomlari (ko'pi bilan 3) */
  subjects: string[]
}

export interface ActivityTeachersReport {
  from: string
  to: string
  mode: 'daily' | 'lesson'
  /** shu sanadan boshlab kunlar hali yakunlanmagan */
  pendingFrom: string
  filtered: boolean
  minWeeklyLessons: number
  teachers: ActivityTeacherRow[]
  lastRun: ActivityLastRun | null
}

/** Issiqlik xaritasi: `GET /teacher-activity/weeks` */
export interface HeatmapWeek {
  weekStart: string
  weekEnd: string
  hasPending: boolean
}
export interface HeatmapCell {
  weekStart: string
  planned: number
  graded: number
  gradedPct: number | null
  excludedDays: number
}
export interface HeatmapTeacher {
  id: string
  fullName: string
  isActive: boolean
  subjects: string[]
  total: { planned: number; graded: number; gradedPct: number | null }
  weeks: HeatmapCell[]
}
export interface ActivityWeeksReport {
  weeks: HeatmapWeek[]
  teachers: HeatmapTeacher[]
  threshold: number
}
export interface ActivityWeeksParams {
  weeks?: number
  to?: string
  subjectId?: string
  classId?: string
  includeInactive?: boolean
}

export interface ActivityWeek {
  weekStart: string
  planned: number
  graded: number
  gradedPct: number | null
  attended: number | null
  attendedPct: number | null
  gradesCount: number
  avgLateDays: number | null
  activeDays: number
  hasPending: boolean
}

export interface ActivityClassSubject {
  classId: string
  subjectId: string
  className: string | null
  subjectName: string | null
  planned: number
  graded: number
  attended: number | null
  gradedPct: number | null
  attendedPct: number | null
}

export interface ActivityDay {
  date: string
  planned: number
  graded: number
  attended: number | null
  gradesCount: number
  writeActions: number
  excluded: 'holiday' | 'leave' | string | null
  pending: boolean
}

export interface ActivityTeacherDetail {
  teacher: { id: string; fullName: string; isActive: boolean }
  from: string
  to: string
  mode: 'daily' | 'lesson'
  pendingFrom: string
  summary: ActivitySummary
  lastActivityAt: string | null
  lastWriteDate: string | null
  weeks: ActivityWeek[]
  classSubjects: ActivityClassSubject[]
  lateness: { buckets: LateBuckets; avgLateDays: number | null }
  days: ActivityDay[]
  lastRun: ActivityLastRun | null
}

export interface ActivityNetworkRow {
  schoolId: string
  name: string
  isActive: boolean
  attendanceMode: 'daily' | 'lesson'
  teachers: number
  teachersWithData: number
  planned: number
  graded: number
  gradedPct: number | null
  gradedByOthers: number
  attendedPct: number | null
  avgLateDays: number | null
  unplannedGrades: number
  noTimetableTeachers: number
  lowDataTeachers: number
  pendingFrom: string
  lastComputedAt: string | null
}

export interface ActivityNetworkReport {
  from: string
  to: string
  schools: ActivityNetworkRow[]
  totals: {
    schools: number
    teachers: number
    planned: number
    graded: number
    gradedPct: number | null
    unplannedGrades: number
    noTimetableTeachers: number
  }
  lastRun: ActivityLastRun | null
  generatedAt: string
  tookMs: number
}

// ---- Ogohlantirishlar ----
export type WarningStatus = 'candidate' | 'sent' | 'dismissed'
export type WarningReason = 'graded' | 'attendance' | 'late'
export type WarningLevel = 1 | 2 | 3

/** Muzlatilgan nusxa: keyingi qayta hisoblar ogohlantirishdagi raqamni o'zgartirmaydi */
export interface WarningMetrics {
  planned: number
  graded: number
  gradedPct: number | null
  attendedPct: number | null
  avgLateDays: number | null
}

export interface ActivityWarning {
  id: string
  teacherId: string
  teacherName: string | null
  /** haftaning dushanba sanasi */
  weekKey: string
  level: WarningLevel
  reasons: WarningReason[]
  metrics: WarningMetrics
  status: WarningStatus
  decidedBy: string | null
  decidedAt: string | null
  dismissReason: string | null
  sentAt: string | null
  seenAt: string | null
  createdAt: string
}

export interface ActivityWarningsParams {
  status?: WarningStatus
  weekKey?: string
  teacherId?: string
}

/** O'qituvchi o'ziniki: qaror/rad sababi ko'rinmaydi */
export interface MyWarning {
  id: string
  weekKey: string
  level: WarningLevel
  reasons: WarningReason[]
  metrics: WarningMetrics
  sentAt: string | null
  seenAt: string | null
}

export interface EvaluateResult {
  skipped: 'disabled' | 'not_finished' | 'pending' | null
  weekKey: string
  created: number
  candidates: number
  sent: number
}

// ---- Kalendar va ta'tillar ----
export type CalendarScope = 'global' | 'school'
export type CalendarKind = 'holiday' | 'vacation' | 'exam_week' | 'other'

export interface CalendarEntry {
  id: string
  scope: CalendarScope
  schoolId: string | null
  from: string
  to: string
  kind: CalendarKind
  title: string
  createdBy: string | null
  createdAt: string
}
export interface CalendarCreatePayload {
  scope: CalendarScope
  from: string
  to: string
  kind: CalendarKind
  title: string
}
export type CalendarUpdatePayload = Partial<Omit<CalendarCreatePayload, 'scope'>>

export interface LeaveEntry {
  id: string
  teacherId: string
  teacherName: string | null
  from: string
  to: string
  reason: string | null
  createdBy: string | null
  createdAt: string
}
export interface LeaveCreatePayload {
  teacherId: string
  from: string
  to: string
  reason?: string
}
export interface LeaveUpdatePayload {
  from?: string
  to?: string
  reason?: string | null
}
export interface LeavesParams extends ActivityRange {
  teacherId?: string
}

const BASE = '/teacher-activity'

export const teacherActivityApi = {
  /** Superadmin: barcha maktablar (tenantsiz) */
  network: (params: ActivityRange = {}) =>
    getData<ActivityNetworkReport>(`${BASE}/network`, params),
  teachers: (params: ActivityTeachersParams = {}) =>
    getData<ActivityTeachersReport>(`${BASE}/teachers`, params),
  weeks: (params: ActivityWeeksParams = {}) =>
    getData<ActivityWeeksReport>(`${BASE}/weeks`, params),
  teacher: (id: string, params: ActivityRange = {}) =>
    getData<ActivityTeacherDetail>(`${BASE}/teachers/${id}`, params),
  /** Excel (blob): faylni brauzerga saqlaydi, nomini qaytaradi */
  exportXlsx: (params: ActivityTeachersParams = {}) =>
    downloadFile(`${BASE}/teachers/export.xlsx`, {
      params: clean(params),
      fallbackName: 'oqituvchilar-faolligi.xlsx',
    }),

  // O'qituvchi o'zi
  me: (params: ActivityRange = {}) => getData<ActivityTeacherDetail>(`${BASE}/me`, params),
  myWarnings: () => getData<{ warnings: MyWarning[] }>(`${BASE}/me/warnings`),
  markSeen: (id: string) =>
    sendData<{ id: string; seenAt: string }>('post', `${BASE}/me/warnings/${id}/seen`),

  // Ogohlantirishlar
  warnings: (params: ActivityWarningsParams = {}) =>
    getData<{ warnings: ActivityWarning[] }>(`${BASE}/warnings`, params),
  sendWarning: (id: string) => sendData<ActivityWarning>('post', `${BASE}/warnings/${id}/send`),
  dismissWarning: (id: string, reason: string) =>
    sendData<ActivityWarning>('post', `${BASE}/warnings/${id}/dismiss`, { reason }),
  /** Faqat superadmin (tanlangan maktab uchun) */
  evaluate: (weekKey?: string) =>
    sendData<EvaluateResult>('post', `${BASE}/warnings/evaluate`, weekKey ? { weekKey } : {}),

  // Kalendar
  calendar: (params: ActivityRange = {}) => getData<CalendarEntry[]>(`${BASE}/calendar`, params),
  createCalendar: (payload: CalendarCreatePayload) =>
    sendData<CalendarEntry>('post', `${BASE}/calendar`, payload),
  updateCalendar: (id: string, payload: CalendarUpdatePayload) =>
    sendData<CalendarEntry>('patch', `${BASE}/calendar/${id}`, payload),
  removeCalendar: (id: string) => deleteData<{ id: string }>(`${BASE}/calendar/${id}`),

  // Ta'tillar
  leaves: (params: LeavesParams = {}) => getData<LeaveEntry[]>(`${BASE}/leaves`, params),
  createLeave: (payload: LeaveCreatePayload) =>
    sendData<LeaveEntry>('post', `${BASE}/leaves`, payload),
  updateLeave: (id: string, payload: LeaveUpdatePayload) =>
    sendData<LeaveEntry>('patch', `${BASE}/leaves/${id}`, payload),
  removeLeave: (id: string) => deleteData<{ id: string }>(`${BASE}/leaves/${id}`),
}
