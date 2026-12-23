import type { ParentsSettings } from '@/api/types'

/** Serverdagi (Yuksalish_backend: parents.settings.ts) kalitlar va standart qiymatlar bilan bir xil */
export const PARENTS_KEYS = [
  'enabled',
  'autoLinkByPhone',
  'showGrades',
  'showAttendance',
  'showConduct',
  'showExams',
  'showExamTopics',
  'showRating',
  'showTimetable',
  'showHomeroom',
  'showComments',
  'showConductTeacher',
  'showHomeroomPhone',
  'showPhoto',
  'showFinance',
  'afterLeave',
  'showPastYears',
  'absenceNotify',
  'gradeNotify',
  'digestTime',
  'digestIncludeConduct',
  'digestIncludeAttendance',
  'examNotify',
] as const
export type ParentsKey = (typeof PARENTS_KEYS)[number]
export type ParentsFormErrors = Partial<Record<ParentsKey, string>>

export const ABSENCE_MODES = ['immediate', 'delayed', 'end_of_day', 'off'] as const
export const GRADE_NOTIFY_MODES = ['digest', 'instant', 'low_instant', 'off'] as const
/** Kunlik yakun ishlatiladigan rejimlar */
export const hasDigest = (m: string) => m === 'digest' || m === 'low_instant'
export const DEFAULT_DIGEST_TIME = '19:00'
export const DELAY_MIN = 0
export const DELAY_MAX = 720
export const DEFAULT_END_OF_DAY = '15:00'
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

export const DEFAULT_PARENTS_FORM: ParentsSettings = {
  enabled: false,
  autoLinkByPhone: true,
  showGrades: true,
  showAttendance: true,
  showConduct: true,
  showExams: true,
  showExamTopics: false,
  showRating: true,
  showTimetable: true,
  showHomeroom: true,
  showComments: false,
  showConductTeacher: false,
  showHomeroomPhone: true,
  showPhoto: true,
  showFinance: false,
  afterLeave: 'close',
  showPastYears: false,
  gradeNotify: 'digest',
  digestTime: DEFAULT_DIGEST_TIME,
  digestIncludeConduct: true,
  digestIncludeAttendance: true,
  examNotify: true,
  absenceNotify: { mode: 'delayed', delayMinutes: 15, endOfDayTime: DEFAULT_END_OF_DAY },
}

export function validateParentsSettings(
  v: ParentsSettings,
  t: (key: string, p?: Record<string, unknown>) => string,
): ParentsFormErrors {
  const e: ParentsFormErrors = {}
  const a = v.absenceNotify
  if (
    a?.mode === 'delayed' &&
    (!Number.isInteger(a.delayMinutes) || a.delayMinutes < DELAY_MIN || a.delayMinutes > DELAY_MAX)
  ) {
    e.absenceNotify = t('settingsParents.delayRange')
  }
  if (a?.mode === 'end_of_day' && !TIME_RE.test(a.endOfDayTime ?? DEFAULT_END_OF_DAY)) {
    e.absenceNotify = t('settingsParents.endOfDayInvalid')
  }
  if (hasDigest(v.gradeNotify ?? 'digest') && !TIME_RE.test(v.digestTime ?? DEFAULT_DIGEST_TIME)) {
    e.digestTime = t('settingsParents.digestTimeInvalid')
  }
  return e
}
