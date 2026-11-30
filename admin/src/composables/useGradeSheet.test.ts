import { beforeEach, describe, expect, it, vi } from 'vitest'
import { attendanceApi } from '@/api/attendance.api'
import { gradesApi } from '@/api/grades.api'
import type { GradeSheet, GradeSheetStudent } from '@/api/types'
import { gradeTo100, gradeTone, validateGradeDraft } from '@/utils/grades'
import { useGradeSheet } from './useGradeSheet'

vi.mock('@/api/grades.api', () => ({
  gradesApi: { sheet: vi.fn(), bulk: vi.fn(), remove: vi.fn() },
}))

vi.mock('@/api/attendance.api', () => ({
  attendanceApi: { list: vi.fn() },
}))
const NO_ABSENCE = { items: [], meta: { page: 1, limit: 100, total: 0, totalPages: 1 } }

function student(id: string, over: Partial<GradeSheetStudent> = {}): GradeSheetStudent {
  return {
    studentId: id,
    fullName: `O'quvchi ${id}`,
    studentCode: null,
    grade: null,
    alreadyGraded: false,
    ...over,
  }
}

function graded(id: string, value: number, editable = true): GradeSheetStudent {
  return student(id, {
    alreadyGraded: true,
    grade: {
      id: `g-${id}`,
      studentId: id,
      value,
      comment: null,
      editable,
      teacher: { id: 't1', fullName: 'Aliyev A.' },
    } as never,
  })
}

const sheetOf = (students: GradeSheetStudent[]): GradeSheet => ({
  class: { id: 'c1', name: '7-A' },
  subject: { id: 's1', name: 'Matematika' },
  date: '2026-10-16',
  lessonNo: 0,
  hasTimetable: false,
  lessons: [],
  settings: { editWindowHours: 24, backdateDays: 3 },
  students,
})

async function setup(students: GradeSheetStudent[]) {
  vi.mocked(gradesApi.sheet).mockResolvedValue(sheetOf(students))
  const sh = useGradeSheet(
    () => 'c1',
    () => 's1',
  )
  await sh.load()
  return sh
}

describe('useGradeSheet', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(attendanceApi.list).mockResolvedValue(NO_ABSENCE)
  })

  describe('yo`q o`quvchi (davomat)', () => {
    const absentRec = (studentId: string, lessonNo: number) =>
      ({ studentId, lessonNo, status: { category: 'absent_excused' } }) as never
    const abs = (...r: ReturnType<typeof absentRec>[]) =>
      vi.mocked(attendanceApi.list).mockResolvedValue({ ...NO_ABSENCE, items: r })

    it('kunlik yo`q: baho qo`yib bo`lmaydi, qator belgilanadi', async () => {
      abs(absentRec('1', 0))
      const sh = await setup([student('1'), student('2')])
      expect(sh.rows.value[0]!.absent).toBe('absent_excused')
      expect(sh.rows.value[1]!.absent).toBeNull()
      sh.patch('1', { value: 5 })
      expect(sh.rows.value[0]!.draft.value).toBeNull()
      expect(sh.changedCount.value).toBe(0)
    })

    it('mavjud bahoni faqat o`chirish va bekor qilish mumkin', async () => {
      abs(absentRec('1', 0))
      const sh = await setup([graded('1', 4)])
      sh.patch('1', { value: 5 })
      expect(sh.rows.value[0]!.draft.value).toBe(4)
      sh.patch('1', { value: null })
      expect(sh.rows.value[0]!.draft.value).toBeNull()
      sh.patch('1', { value: 4 })
      expect(sh.rows.value[0]!.draft.value).toBe(4)
    })

    it('dars rejimida boshqa darsdagi yo`q to`smaydi', async () => {
      abs(absentRec('1', 1), {
        studentId: '1',
        lessonNo: 2,
        status: { category: 'present' },
      } as never)
      const sh = await setup([student('1')])
      // lessonNo=0 (jadvalsiz): faqat bitta dars yozuvi yo`q bo`lsa kun bo`yi yo`q emas
      expect(sh.rows.value[0]!.absent).toBeNull()
    })

    it('ommaviy 400: items.<id> qatorga bog`lanadi, bulkErrors to`ladi', async () => {
      const { ApiError } = await import('@/api/errors')
      const sh = await setup([student('1'), student('2')])
      sh.patch('1', { value: 5 })
      vi.mocked(gradesApi.bulk).mockRejectedValue(
        new ApiError('VALIDATION_ERROR', '1 ta o`quvchi yo`q', 400, [
          { path: 'items.1', message: 'O`quvchi 1: yo`q' },
        ]),
      )
      await expect(sh.save()).rejects.toBeTruthy()
      expect(sh.bulkErrors.value).toEqual([{ studentId: '1', message: 'O`quvchi 1: yo`q' }])
      expect(sh.rows.value[0]!.serverError).toBe('O`quvchi 1: yo`q')
    })
  })

  describe('bahoni bekor qilish (qayta bosish)', () => {
    it("yangi qatorda tanlovni olib tashlash — o'zgarish emas", async () => {
      const sh = await setup([student('1')])
      sh.patch('1', { value: 4 })
      expect(sh.changedCount.value).toBe(1)
      sh.patch('1', { value: null })
      expect(sh.changedCount.value).toBe(0)
      expect(sh.canSave.value).toBe(false)
    })

    it("saqlangan baho bo'shatilsa — xatosiz o'zgarish, saqlashda DELETE, bulk yo'q", async () => {
      const sh = await setup([graded('1', 5), student('2')])
      sh.patch('1', { value: null })
      expect(sh.changedCount.value).toBe(1)
      expect(sh.errorsOf(sh.rows.value[0]!)).toEqual({})
      expect(sh.statusOf(sh.rows.value[0]!)).toBe('dirty')
      expect(sh.canSave.value).toBe(true)
      expect(sh.buildItems()).toEqual([])
      vi.mocked(gradesApi.remove).mockResolvedValue()
      vi.mocked(gradesApi.sheet).mockResolvedValue(sheetOf([student('1'), student('2')]))
      const res = await sh.save()
      expect(gradesApi.remove).toHaveBeenCalledWith('g-1')
      expect(gradesApi.bulk).not.toHaveBeenCalled()
      expect(res).toMatchObject({ created: 0, updated: 0, deleted: 1, failed: [] })
      expect(sh.changedCount.value).toBe(0)
    })

    it("o'chirish va yangi baho birga; o'chirish xatosi qatorga yoziladi", async () => {
      const sh = await setup([graded('1', 5), student('2')])
      sh.patch('1', { value: null })
      sh.patch('2', { value: 3 })
      vi.mocked(gradesApi.bulk).mockResolvedValue({ created: 1, updated: 0, failed: [] })
      vi.mocked(gradesApi.remove).mockRejectedValue(new Error('Tahrir muddati tugagan'))
      vi.mocked(gradesApi.sheet).mockResolvedValue(sheetOf([graded('1', 5), graded('2', 3)]))
      const res = await sh.save()
      expect(gradesApi.bulk).toHaveBeenCalledWith(
        expect.objectContaining({ items: [{ studentId: '2', value: 3, comment: null }] }),
      )
      expect(res?.deleted).toBe(0)
      expect(res?.failed).toEqual([
        expect.objectContaining({ studentId: '1', message: 'Tahrir muddati tugagan' }),
      ])
      expect(sh.rows.value[0]!.serverError).toBe('Tahrir muddati tugagan')
    })
  })

  it('yuklangach: nom, "allaqachon baholangan" qatorlar va progress', async () => {
    const sh = await setup([graded('1', 5), student('2'), student('3')])
    expect(sh.className.value).toBe('7-A')
    expect(sh.subjectName.value).toBe('Matematika')
    expect(sh.changedCount.value).toBe(0)
    expect(sh.gradedCount.value).toBe(1)
    expect(sh.total.value).toBe(3)
    expect(sh.statusOf(sh.rows.value[0]!)).toBe('saved')
    expect(sh.rows.value[0]!.gradedBy).toBe('Aliyev A.')
    expect(sh.statusOf(sh.rows.value[1]!)).toBe('empty')
    expect(sh.canSave.value).toBe(false)
  })

  it("sinf yoki fan tanlanmagan bo'lsa so'rov yuborilmaydi", async () => {
    const sh = useGradeSheet(
      () => '',
      () => 's1',
    )
    await sh.load()
    expect(gradesApi.sheet).not.toHaveBeenCalled()
    expect(sh.rows.value).toEqual([])
  })

  it('tez baho tanlash: dirty, asl holatga qaytsa o`zgarish emas', async () => {
    const sh = await setup([graded('1', 4), student('2')])
    sh.patch('1', { value: 5 })
    expect(sh.isDirty(sh.rows.value[0]!)).toBe(true)
    expect(sh.statusOf(sh.rows.value[0]!)).toBe('dirty')
    sh.patch('1', { value: 4 })
    expect(sh.changedCount.value).toBe(0)
    sh.patch('2', { value: 3 })
    expect(sh.changedCount.value).toBe(1)
    expect(sh.canSave.value).toBe(true)
  })

  it("faqat o'zgargan qatorlar yuboriladi (comment bo'sh -> null)", async () => {
    const sh = await setup([graded('1', 4), student('2'), student('3')])
    sh.patch('2', { value: 5, comment: '  a`lo  ' })
    sh.patch('3', { comment: 'faqat izoh' }) // qiymatsiz: xato qator, yuborilmaydi
    expect(sh.invalidDirty.value).toHaveLength(1)
    expect(sh.canSave.value).toBe(false)
    sh.patch('3', { comment: '' })
    expect(sh.buildItems()).toEqual([{ studentId: '2', value: 5, comment: 'a`lo' }])
    vi.mocked(gradesApi.bulk).mockResolvedValue({ created: 1, updated: 0, failed: [] })
    const res = await sh.save()
    expect(res?.created).toBe(1)
    expect(gradesApi.bulk).toHaveBeenCalledWith({
      classId: 'c1',
      subjectId: 's1',
      date: expect.any(String),
      lessonNo: 0,
      items: [{ studentId: '2', value: 5, comment: 'a`lo' }],
    })
  })

  it("qulflangan (tahrir oynasi o'tgan) qator o'zgarmaydi", async () => {
    const sh = await setup([graded('1', 4, false)])
    expect(sh.statusOf(sh.rows.value[0]!)).toBe('locked')
    sh.patch('1', { value: 2 })
    expect(sh.changedCount.value).toBe(0)
    expect(sh.rows.value[0]!.draft.value).toBe(4)
  })

  it('bulk xatosi qatorda ko`rinadi, qoralama saqlanadi', async () => {
    const sh = await setup([student('1')])
    sh.patch('1', { value: 3 })
    vi.mocked(gradesApi.bulk).mockResolvedValue({
      created: 0,
      updated: 0,
      failed: [{ studentId: '1', code: 'CONFLICT', message: 'Band' }],
    })
    // qayta yuklashda ham qoralama yo'qolmaydi
    vi.mocked(gradesApi.sheet).mockResolvedValue(sheetOf([student('1')]))
    await sh.save()
    expect(sh.rows.value[0]!.serverError).toBe('Band')
    expect(sh.rows.value[0]!.draft.value).toBe(3)
    expect(sh.statusOf(sh.rows.value[0]!)).toBe('error')
  })
})

describe('utils/grades', () => {
  it('validateGradeDraft: 2–5 majburiy, izoh uzunligi', () => {
    expect(validateGradeDraft({ value: null, comment: '' })).toEqual({ value: 'required' })
    expect(validateGradeDraft({ value: 1, comment: '' })).toEqual({ value: 'range' })
    expect(validateGradeDraft({ value: 6, comment: '' })).toEqual({ value: 'range' })
    expect(validateGradeDraft({ value: 4, comment: '' })).toEqual({})
    expect(validateGradeDraft({ value: 4, comment: 'x'.repeat(501) })).toEqual({
      comment: 'commentTooLong',
    })
  })

  it('gradeTo100 va rang', () => {
    expect(gradeTo100(5)).toBe(100)
    expect(gradeTo100(4)).toBe(80)
    expect(gradeTo100(4.35)).toBe(87)
    expect(gradeTone(5)).toBe('success')
    expect(gradeTone(2)).toBe('danger')
    expect(gradeTone(null)).toBe('neutral')
  })
})

describe('useGradeSheet: darslar', () => {
  beforeEach(() => vi.clearAllMocks())

  const lessonOf = (lessonNo: number, over = {}) => ({
    lessonNo,
    teacher: { id: 't1', fullName: 'Aliyev A.' },
    cancelled: false,
    room: null,
    mine: true,
    ...over,
  })
  const withLessons = (
    lessonNo: number | null,
    lessons: ReturnType<typeof lessonOf>[],
    students = [student('1')],
  ): GradeSheet => ({
    ...sheetOf(students),
    lessonNo,
    hasTimetable: true,
    lessons,
  })

  it('dars yo`q: lessonNo 0, tanlagich kerak emas, payload lessonNo: 0', async () => {
    const sh = await setup([student('1')])
    expect(sh.lessons.value).toEqual([])
    expect(sh.lessonNo.value).toBe(0)
    expect(sh.needsLesson.value).toBe(false)
    sh.patch('1', { value: 4 })
    vi.mocked(gradesApi.bulk).mockResolvedValue({ created: 1, updated: 0, failed: [] })
    await sh.save()
    expect(vi.mocked(gradesApi.bulk).mock.calls[0]![0]).toMatchObject({ lessonNo: 0 })
  })

  it('bitta dars: server aniqlaydi, payloadda shu dars', async () => {
    vi.mocked(gradesApi.sheet).mockResolvedValue(withLessons(2, [lessonOf(2)]))
    const sh = useGradeSheet(
      () => 'c1',
      () => 's1',
    )
    await sh.load()
    expect(sh.lessonNo.value).toBe(2)
    expect(sh.needsLesson.value).toBe(false)
    sh.patch('1', { value: 5 })
    vi.mocked(gradesApi.bulk).mockResolvedValue({ created: 1, updated: 0, failed: [] })
    await sh.save()
    expect(vi.mocked(gradesApi.bulk).mock.calls[0]![0]).toMatchObject({ lessonNo: 2 })
  })

  it('bir nechta dars: tanlanmaguncha saqlab bo`lmaydi; tanlansa varaq shu dars uchun yuklanadi', async () => {
    const many = [lessonOf(1), lessonOf(3)]
    vi.mocked(gradesApi.sheet).mockResolvedValueOnce(withLessons(null, many))
    const sh = useGradeSheet(
      () => 'c1',
      () => 's1',
    )
    await sh.load()
    expect(sh.lessonNo.value).toBeNull()
    expect(sh.needsLesson.value).toBe(true)
    sh.patch('1', { value: 4 })
    expect(sh.canSave.value).toBe(false)
    expect(await sh.save()).toBeNull()
    expect(gradesApi.bulk).not.toHaveBeenCalled()

    vi.mocked(gradesApi.sheet).mockResolvedValue(withLessons(3, many))
    await sh.pickLesson(3)
    expect(vi.mocked(gradesApi.sheet).mock.calls.at(-1)).toEqual([
      'c1',
      's1',
      expect.any(String),
      3,
    ])
    expect(sh.lessonNo.value).toBe(3)
    expect(sh.needsLesson.value).toBe(false)
  })
})
