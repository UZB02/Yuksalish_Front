import { describe, expect, it } from 'vitest'
import {
  DEFAULT_TEACHER_ACTIVITY_FORM,
  formatTeacherActivityValue,
  validateTeacherActivitySettings,
} from './teacherActivityForm'

const t = (k: string) => k

describe('teacherActivity sozlama formasi', () => {
  it('standart: o`chiq, tasdiq bilan, 70%', () => {
    expect(DEFAULT_TEACHER_ACTIVITY_FORM.enabled).toBe(false)
    expect(DEFAULT_TEACHER_ACTIVITY_FORM.warnMode).toBe('approve')
    expect(DEFAULT_TEACHER_ACTIVITY_FORM.minGradedPct).toBe(70)
    expect(validateTeacherActivitySettings(DEFAULT_TEACHER_ACTIVITY_FORM, t)).toEqual({})
  })
  it('server chegaralari', () => {
    const e = validateTeacherActivitySettings(
      {
        ...DEFAULT_TEACHER_ACTIVITY_FORM,
        minGradedPct: 120,
        minPlannedLessons: 2.5,
        evaluateWeekday: 9,
        evaluateTime: '25:00',
        consecutiveWeeksToEscalate: NaN,
      },
      t,
    )
    expect(Object.keys(e).sort()).toEqual(
      [
        'consecutiveWeeksToEscalate',
        'evaluateTime',
        'evaluateWeekday',
        'minGradedPct',
        'minPlannedLessons',
      ].sort(),
    )
  })
  it('qiymat matni', () => {
    expect(formatTeacherActivityValue(t, 'minGradedPct', DEFAULT_TEACHER_ACTIVITY_FORM)).toBe('70%')
    expect(formatTeacherActivityValue(t, 'enabled', DEFAULT_TEACHER_ACTIVITY_FORM)).toBe(
      'settings.no',
    )
    expect(formatTeacherActivityValue(t, 'warnMode', DEFAULT_TEACHER_ACTIVITY_FORM)).toBe(
      'settingsTeacherActivity.options.warnMode.approve',
    )
  })
})
