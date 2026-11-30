import { describe, expect, it } from 'vitest'
import type { AttendanceRecord } from '@/api/types'
import { buildAbsenceMap, dayAbsence, gradeAbsence } from './absence'

const rec = (studentId: string, lessonNo: number, category: string): AttendanceRecord =>
  ({ studentId, lessonNo, status: { category } }) as unknown as AttendanceRecord

describe('absence', () => {
  it("kunlik yo'q butun kunni yopadi, late to'smaydi", () => {
    const m = buildAbsenceMap([rec('a', 0, 'absent_excused'), rec('b', 0, 'late')])
    expect(gradeAbsence(m.get('a'), 3)).toBe('absent_excused')
    expect(dayAbsence(m.get('a'))).toBe('absent_excused')
    expect(gradeAbsence(m.get('b'), 0)).toBeNull()
  })
  it("dars rejimida faqat o'sha dars; hammasi yo'q bo'lsa kun bo'yi", () => {
    const m = buildAbsenceMap([rec('a', 1, 'absent_unexcused'), rec('a', 2, 'present')])
    expect(gradeAbsence(m.get('a'), 1)).toBe('absent_unexcused')
    expect(gradeAbsence(m.get('a'), 2)).toBeNull()
    expect(gradeAbsence(m.get('a'), 0)).toBeNull()
    expect(dayAbsence(m.get('a'))).toBeNull()
    const all = buildAbsenceMap([rec('a', 1, 'absent_excused'), rec('a', 2, 'absent_unexcused')])
    expect(dayAbsence(all.get('a'))).toBe('absent_unexcused')
    expect(gradeAbsence(all.get('a'), 0)).toBe('absent_unexcused')
  })
})
