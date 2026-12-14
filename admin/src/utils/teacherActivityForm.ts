import type { TeacherActivitySettings, TeacherActivityWarnMode } from '@/api/types'

export const TEACHER_ACTIVITY_KEYS = [
  'enabled',
  'warnMode',
  'minGradedPct',
  'minAttendancePct',
  'maxAvgLateDays',
  'minPlannedLessons',
  'evaluateWeekday',
  'evaluateTime',
  'consecutiveWeeksToEscalate',
  'notifyTeacher',
  'notifyAdmins',
] as const satisfies readonly (keyof TeacherActivitySettings)[]
export type TeacherActivityKey = (typeof TEACHER_ACTIVITY_KEYS)[number]
export type TeacherActivityFormErrors = Partial<Record<TeacherActivityKey, string>>

export const WARN_MODES: readonly TeacherActivityWarnMode[] = ['approve', 'auto', 'off']
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const

/** Backend standartlari (teacherActivity.settings.ts): bo'lim standart holatda O'CHIQ */
export const DEFAULT_TEACHER_ACTIVITY_FORM: TeacherActivitySettings = {
  enabled: false,
  minGradedPct: 70,
  minAttendancePct: 90,
  maxAvgLateDays: 2,
  minPlannedLessons: 4,
  evaluateWeekday: 3,
  evaluateTime: '09:00',
  warnMode: 'approve',
  consecutiveWeeksToEscalate: 3,
  notifyTeacher: true,
  notifyAdmins: true,
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/

type Translate = (key: string, params?: Record<string, unknown>) => string

/** Server qoidalari bilan bir xil chegaralar (zod sxema) */
export function validateTeacherActivitySettings(
  v: TeacherActivitySettings,
  t: Translate,
): TeacherActivityFormErrors {
  const e: TeacherActivityFormErrors = {}
  const num = (k: TeacherActivityKey, x: unknown, min: number, max: number, int = false) => {
    const n = Number(x)
    if (
      x === '' ||
      x === null ||
      Number.isNaN(n) ||
      n < min ||
      n > max ||
      (int && !Number.isInteger(n))
    ) {
      e[k] = t(
        int ? 'settingsTeacherActivity.errors.int' : 'settingsTeacherActivity.errors.range',
        { min, max },
      )
    }
  }
  num('minGradedPct', v.minGradedPct, 0, 100)
  num('minAttendancePct', v.minAttendancePct, 0, 100)
  num('maxAvgLateDays', v.maxAvgLateDays, 0, 60)
  num('minPlannedLessons', v.minPlannedLessons, 1, 100, true)
  num('evaluateWeekday', v.evaluateWeekday, 1, 7, true)
  num('consecutiveWeeksToEscalate', v.consecutiveWeeksToEscalate, 1, 12, true)
  if (!HHMM.test(String(v.evaluateTime ?? '')))
    e.evaluateTime = t('settingsTeacherActivity.errors.time')
  if (!WARN_MODES.includes(v.warnMode)) e.warnMode = t('validation.required')
  return e
}

/** Qiymatni o'zgarishlar xulosasi va "global qiymat" yozuvi uchun matnga aylantiradi */
export function formatTeacherActivityValue(
  t: Translate,
  key: TeacherActivityKey,
  v: TeacherActivitySettings,
): string {
  const value = v[key]
  if (key === 'warnMode') return t(`settingsTeacherActivity.options.warnMode.${String(value)}`)
  if (key === 'evaluateWeekday') return t(`settingsTelegram.weekdaysFull.${String(value)}`)
  if (typeof value === 'boolean') return value ? t('settings.yes') : t('settings.no')
  if (key === 'minGradedPct' || key === 'minAttendancePct') return `${String(value)}%`
  return String(value)
}
