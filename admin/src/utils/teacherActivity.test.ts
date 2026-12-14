import { describe, expect, it } from 'vitest'
import { ApiError } from '@/api/errors'
import type { ActivityTeacherRow } from '@/api/teacherActivity.api'
import type { HeatmapCell, HeatmapTeacher } from '@/api/teacherActivity.api'
import {
  activityGroup,
  cellPct,
  groupCounts,
  groupHeatTeachers,
  heatBin,
  lastActivityDaysAgo,
  trendSign,
  weekTrend,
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

describe('4 guruhli taqsimot', () => {
  const g = (planned: number, graded: number, extra = {}) =>
    activityGroup(
      { planned, graded, gradedPct: planned ? (graded / planned) * 100 : null, ...extra },
      70,
    )
  it('chegaralar: foydalanmayapti / past / o`rtacha / yaxshi', () => {
    expect(g(10, 0)).toBe('unused')
    expect(g(100, 1)).toBe('low') // 1%
    expect(g(100, 49)).toBe('low')
    expect(g(100, 50)).toBe('mid')
    expect(g(100, 69)).toBe('mid')
    expect(g(100, 70)).toBe('good')
    expect(g(10, 10)).toBe('good')
  })
  it('chiziqdan tashqari: jadvalsiz, kam ma`lumot (ular ustun)', () => {
    expect(g(0, 0)).toBe('nott')
    expect(g(10, 0, { noTimetable: true })).toBe('nott')
    expect(g(3, 0, { lowData: true })).toBe('lowData')
    expect(g(3, 3, { lowData: true })).toBe('lowData')
  })
  it('chegara 50 dan kichik bo`lsa o`rtacha guruh bo`sh qoladi', () => {
    const f = (graded: number) => activityGroup({ planned: 100, graded, gradedPct: graded }, 40)
    expect(f(30)).toBe('low')
    expect(f(45)).toBe('good')
  })
  it('groupCounts hammasini sanaydi', () => {
    const rows = [
      { planned: 10, graded: 0, gradedPct: 0 },
      { planned: 10, graded: 2, gradedPct: 20 },
      { planned: 10, graded: 6, gradedPct: 60 },
      { planned: 10, graded: 9, gradedPct: 90 },
      { planned: 0, graded: 0, gradedPct: null, noTimetable: true },
      { planned: 2, graded: 1, gradedPct: 50, lowData: true },
    ]
    expect(groupCounts(rows, 70)).toEqual({
      unused: 1,
      low: 1,
      mid: 1,
      good: 1,
      lowData: 1,
      nott: 1,
    })
  })
})

describe('oxirgi faollik va saralash', () => {
  it('kunlar farqi Toshkent kuni bilan', () => {
    // 2026-12-09T20:00Z = Toshkentda 10-dekabr 01:00
    expect(lastActivityDaysAgo('2026-12-09T20:00:00Z', '2026-12-10')).toBe(0)
    expect(lastActivityDaysAgo('2026-12-09T05:00:00Z', '2026-12-10')).toBe(1)
    expect(lastActivityDaysAgo('2026-12-01T05:00:00Z', '2026-12-10')).toBe(9)
    expect(lastActivityDaysAgo(null, '2026-12-10')).toBeNull()
  })
  it('foiz teng bo`lsa oxirgi faolligi eskisi oldin (hech qachon — eng birinchi)', () => {
    const rows = [
      row({ fullName: 'A', gradedPct: 0, lastActivityAt: '2026-12-09T05:00:00Z' }),
      row({ fullName: 'B', gradedPct: 0, lastActivityAt: '2026-11-01T05:00:00Z' }),
      row({ fullName: 'C', gradedPct: 0, lastActivityAt: null }),
      row({ fullName: 'D', gradedPct: 10, lastActivityAt: null }),
    ]
    expect(sortTeachers(rows, 'graded', 'asc').map((r) => r.fullName)).toEqual(['C', 'B', 'A', 'D'])
  })
})

describe('issiqlik xaritasi', () => {
  const cell = (planned: number, pct: number | null): HeatmapCell => ({
    weekStart: '2026-12-07',
    planned,
    graded: 0,
    gradedPct: pct,
    excludedDays: 0,
  })
  const teacher = (id: string, name: string, pcts: (number | null)[], total: number | null) =>
    ({
      id,
      fullName: name,
      isActive: true,
      subjects: [],
      total: {
        planned: total === null ? 0 : 10,
        graded: total ? Math.round(total / 10) : 0,
        gradedPct: total,
      },
      weeks: pcts.map((p) => cell(p === null ? 0 : 10, p)),
    }) as HeatmapTeacher
  it('planned=0 katak null (dars yo`q)', () => {
    expect(cellPct(cell(0, null))).toBeNull()
    expect(cellPct(cell(0, 0))).toBeNull()
    expect(cellPct(cell(5, 0))).toBe(0)
    expect(cellPct(undefined)).toBeNull()
  })
  it('trend: oxirgi hafta va 4 hafta oldin', () => {
    const w = [10, 20, 30, 40, 50, 60].map((p) => cell(10, p))
    expect(weekTrend(w)).toBe(40) // 60 - 20
    expect(
      weekTrend([cell(0, null), cell(10, 5), cell(10, 5), cell(10, 5), cell(10, 5)]),
    ).toBeNull()
    expect(weekTrend([cell(10, 5)])).toBeNull()
    expect(trendSign(6)).toBe('up')
    expect(trendSign(-6)).toBe('down')
    expect(trendSign(5)).toBe('flat')
  })
  it('rang pog`onasi', () => {
    expect([0, 24, 25, 49, 50, 69, 70, 89, 90, 100].map((v) => heatBin(v, 70))).toEqual([
      0, 0, 1, 1, 2, 2, 3, 3, 4, 4,
    ])
  })
  it('qatorlar 4 guruhga bo`linadi, bo`sh guruh tushadi, dars yo`qlar oxirida', () => {
    const ts = [
      teacher('a', 'Aaa', [0, 0, 0, 0, 0], 0),
      teacher('b', 'Bbb', [60, 60, 60, 60, 60], 60),
      teacher('c', 'Ccc', [90, 90, 90, 90, 90], 90),
      teacher('d', 'Ddd', [80, 80, 80, 80, 40], 80),
      teacher('e', 'Eee', [null, null, null, null, null], null),
    ]
    const groups = groupHeatTeachers(ts, 70, 'last')
    expect(groups.map((x) => x.group)).toEqual(['unused', 'mid', 'good', 'nott'])
    // yaxshi guruhda oxirgi hafta o'sish: d (40) c (90) dan oldin
    expect(groups[2]!.teachers.map((x) => x.id)).toEqual(['d', 'c'])
    expect(groupHeatTeachers(ts, 70, 'name')[2]!.teachers.map((x) => x.id)).toEqual(['c', 'd'])
    // trend: d eng ko'p tushgan (40-80=-40) birinchi
    expect(groupHeatTeachers(ts, 70, 'trend')[2]!.teachers.map((x) => x.id)).toEqual(['d', 'c'])
  })
})
