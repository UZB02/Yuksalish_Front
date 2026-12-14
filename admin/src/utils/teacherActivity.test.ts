import { describe, expect, it } from 'vitest'
import { ApiError } from '@/api/errors'
import type { ActivityTeacherRow } from '@/api/teacherActivity.api'
import {
  activityErrorMessage,
  activityStatus,
  isStaleError,
  overallGradedPct,
  periodRange,
  previousRange,
  rangeLabel,
  recentWeekKeys,
  sortTeachers,
  statusCounts,
  validRange,
} from './teacherActivity'

const row = (o: Partial<ActivityTeacherRow>): ActivityTeacherRow =>
  ({
    teacherId: 't',
    fullName: 'A',
    isActive: true,
    planned: 10,
    graded: 8,
    gradedPct: 80,
    attended: null,
    attendedPct: null,
    avgLateDays: null,
    activeDays: 3,
    noTimetable: false,
    lowData: false,
    lastActivityAt: null,
    ...o,
  }) as ActivityTeacherRow

describe('davrlar', () => {
  // 2026-12-10: chorshanba
  it('shu hafta, o`tgan hafta, oy', () => {
    expect(periodRange('thisWeek', '2026-12-10')).toEqual({ from: '2026-12-07', to: '2026-12-10' })
    expect(periodRange('lastWeek', '2026-12-10')).toEqual({ from: '2026-11-30', to: '2026-12-06' })
    expect(periodRange('month', '2026-12-10')).toEqual({ from: '2026-12-01', to: '2026-12-10' })
    expect(periodRange('custom', '2026-12-10')).toBeNull()
  })
  it('oldingi teng davr', () => {
    expect(previousRange({ from: '2026-11-30', to: '2026-12-06' })).toEqual({
      from: '2026-11-23',
      to: '2026-11-29',
    })
  })
  it('server chegarasi: from<=to va <=366 kun', () => {
    expect(validRange({ from: '2026-12-01', to: '2026-12-07' })).toBe(true)
    expect(validRange({ from: '2026-12-08', to: '2026-12-07' })).toBe(false)
    expect(validRange({ from: '2025-01-01', to: '2026-12-07' })).toBe(false)
    expect(validRange({ from: '', to: '2026-12-07' })).toBe(false)
  })
  it('oralig`i matni va oxirgi haftalar', () => {
    expect(rangeLabel('2026-12-07', '2026-12-13')).toBe('7–13-dekabr')
    expect(rangeLabel('2026-11-28', '2026-12-04')).toBe('28-noyabr – 4-dekabr')
    expect(rangeLabel('2026-12-07', '2026-12-07')).toBe('7-dekabr')
    expect(recentWeekKeys('2026-12-10', 3)).toEqual(['2026-11-30', '2026-11-23', '2026-11-16'])
  })
})

describe('holat', () => {
  it('jadvalsiz > kam ma`lumot > past > normal', () => {
    expect(activityStatus({ noTimetable: true, lowData: true, gradedPct: 10 }, 70)).toBe('nott')
    expect(activityStatus({ noTimetable: false, lowData: true, gradedPct: 10 }, 70)).toBe('low')
    expect(activityStatus({ noTimetable: false, lowData: false, gradedPct: null }, 70)).toBe('low')
    expect(activityStatus({ noTimetable: false, lowData: false, gradedPct: 69.9 }, 70)).toBe('bad')
    expect(activityStatus({ noTimetable: false, lowData: false, gradedPct: 70 }, 70)).toBe('ok')
  })
  it('chegara sozlamadan keladi', () => {
    const s = { noTimetable: false, lowData: false, gradedPct: 75 }
    expect(activityStatus(s, 80)).toBe('bad')
    expect(statusCounts([s, { ...s, gradedPct: 90 }], 80)).toEqual({
      bad: 1,
      ok: 1,
      low: 0,
      nott: 0,
    })
  })
  it('umumiy foiz jadvalsizlarni hisobga olmaydi', () => {
    const rows = [
      row({ planned: 10, graded: 5 }),
      row({ planned: 10, graded: 10 }),
      row({ planned: 99, graded: 0, noTimetable: true }),
    ]
    expect(overallGradedPct(rows)).toBe(75)
    expect(overallGradedPct([row({ noTimetable: true })])).toBeNull()
  })
})

describe('saralash', () => {
  it('qiymati yo`qlar har doim oxirida', () => {
    const rows = [
      row({ fullName: 'B', gradedPct: null }),
      row({ fullName: 'C', gradedPct: 50 }),
      row({ fullName: 'D', gradedPct: 90 }),
    ]
    expect(sortTeachers(rows, 'graded', 'asc').map((r) => r.fullName)).toEqual(['C', 'D', 'B'])
    expect(sortTeachers(rows, 'graded', 'desc').map((r) => r.fullName)).toEqual(['D', 'C', 'B'])
    expect(sortTeachers(rows, 'name', 'desc').map((r) => r.fullName)).toEqual(['D', 'C', 'B'])
  })
})

describe('xato xabarlari', () => {
  const t = (k: string) => k
  it('409/404/403 tushunarli kalitlar', () => {
    expect(activityErrorMessage(new ApiError('CONFLICT', 'x', 409), t)).toBe(
      'teacherActivity.errors.conflict',
    )
    expect(activityErrorMessage(new ApiError('NOT_FOUND', 'x', 404), t)).toBe(
      'teacherActivity.errors.notFound',
    )
    expect(activityErrorMessage(new ApiError('FORBIDDEN', 'x', 403), t)).toBe(
      'teacherActivity.errors.forbidden',
    )
  })
  it('eskirgan ro`yxat xatosi', () => {
    expect(isStaleError(new ApiError('CONFLICT', 'x', 409))).toBe(true)
    expect(isStaleError(new ApiError('NOT_FOUND', 'x', 404))).toBe(true)
    expect(isStaleError(new ApiError('INTERNAL', 'x', 500))).toBe(false)
  })
})

describe('trendRange va formatLastActivity', () => {
  it('qisqa davrda trend 8 haftaga kengayadi, uzun davr o`zgarmaydi', async () => {
    const { trendRange } = await import('./teacherActivity')
    expect(trendRange({ from: '2026-12-07', to: '2026-12-13' })).toEqual({
      from: '2026-10-19',
      to: '2026-12-13',
    })
    expect(trendRange({ from: '2026-09-01', to: '2026-12-13' }).from).toBe('2026-09-01')
  })
  it('Toshkent 00:00 bo`lsa faqat sana, aks holda soat bilan', async () => {
    const { formatLastActivity } = await import('./teacherActivity')
    expect(formatLastActivity('2026-12-12T19:00:00Z')).toBe('13.12')
    expect(formatLastActivity('2026-12-13T05:30:00Z')).toBe('13.12 10:30')
    expect(formatLastActivity(null)).toBe('—')
  })
})
