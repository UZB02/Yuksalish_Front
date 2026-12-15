import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { ApiError } from '@/api/errors'
import type { ConvertPreview, ConvertResult, ConvertState } from '@/api/leads.api'
import { useLeadConvert } from './useLeadConvert'

const api = {
  convertPreview: vi.fn(),
  convertStudent: vi.fn(),
  convertParent: vi.fn(),
  convertContract: vi.fn(),
  convertFinish: vi.fn(),
}
vi.mock('@/api/leads.api', async (orig) => ({
  ...(await orig<typeof import('@/api/leads.api')>()),
  leadsApi: new Proxy(
    {},
    {
      get:
        (_t, k: string) =>
        (...a: unknown[]) =>
          (api as unknown as Record<string, (...x: unknown[]) => unknown>)[k]!(...a),
    },
  ),
}))

const empty: ConvertState = {
  student: null,
  parent: null,
  contract: null,
  finished: false,
  convertedAt: null,
}
const student = { id: 's1', fullName: 'Ali', classId: 'c1', className: '4-A' }
const preview = (state: ConvertState, financeEnabled = true): ConvertPreview => ({
  lead: {
    id: 'l1',
    childFullName: 'Ali',
    birthDate: '2018-04-12',
    gender: 'male',
    stage: 'visit',
    targetGrade: 4,
    targetAcademicYearId: null,
    assessment: null,
  },
  state,
  duplicates: [],
  classes: [],
  missingDocuments: [],
  parent: { exists: false, id: null, fullName: null },
  financeEnabled,
})
const result = (state: ConvertState): ConvertResult =>
  ({ created: true, state, lead: {} }) as unknown as ConvertResult
const form = { classId: 'c1', fullName: 'Ali Valiyev', birthDate: '2018-04-12' }

async function setup(state: ConvertState, canFinance = true, financeEnabled = true) {
  api.convertPreview.mockResolvedValue(preview(state, financeEnabled))
  const c = useLeadConvert(ref('l1'), () => canFinance)
  await c.load()
  return c
}

describe('useLeadConvert: qadamlar', () => {
  beforeEach(() => Object.values(api).forEach((f) => f.mockReset()))

  it("yangi lid: o'quvchi -> ota-ona -> shartnoma -> yakun", async () => {
    const c = await setup(empty)
    expect(c.step.value).toBe('student')
    api.convertStudent.mockResolvedValue(result({ ...empty, student }))
    expect((await c.createStudent(form)).ok).toBe(true)
    expect(c.step.value).toBe('parent')
    api.convertParent.mockResolvedValue(
      result({ ...empty, student, parent: { parentId: 'p1', linkId: 'k1' } }),
    )
    await c.saveParent({ relation: 'mother', isPayer: true })
    expect(c.step.value).toBe('contract')
    api.convertContract.mockResolvedValue(
      result({
        ...empty,
        student,
        parent: { parentId: 'p1', linkId: 'k1' },
        contract: { id: 'ct' },
      }),
    )
    await c.saveContract({ startDate: '2027-09-01', feePlanId: 'fp1' })
    // to'lovchi havolasi ota-ona qadamidan olinadi
    expect(api.convertContract).toHaveBeenCalledWith('l1', {
      startDate: '2027-09-01',
      feePlanId: 'fp1',
      payerLinkId: 'k1',
    })
    expect(c.step.value).toBe('finish')
    api.convertFinish.mockResolvedValue(
      result({ ...empty, student, parent: { parentId: 'p1', linkId: 'k1' }, finished: true }),
    )
    await c.finish()
    expect(c.step.value).toBe('done')
  })

  it("qayta ochilganda bajarilgan qadamlar o'tkazib yuboriladi", async () => {
    const c1 = await setup({ ...empty, student })
    expect(c1.step.value).toBe('parent')
    const c2 = await setup({
      ...empty,
      student,
      parent: { parentId: 'p', linkId: 'k' },
    })
    expect(c2.step.value).toBe('contract')
    const c3 = await setup({
      ...empty,
      student,
      parent: { parentId: 'p', linkId: 'k' },
      finished: true,
    })
    expect(c3.step.value).toBe('done')
  })

  it("ruxsatsiz (finance.manage yo'q) yoki moliya o'chiq: shartnoma qadami yo'q", async () => {
    const parentDone = { ...empty, student, parent: { parentId: 'p', linkId: 'k' } }
    const noPerm = await setup(parentDone, false, true)
    expect(noPerm.showContract.value).toBe(false)
    expect(noPerm.step.value).toBe('finish')
    const financeOff = await setup(parentDone, true, false)
    expect(financeOff.showContract.value).toBe(false)
    expect(financeOff.step.value).toBe('finish')
  })

  it("mavjud shartnoma bo'lsa shartnoma qadami qayta so'ralmaydi", async () => {
    const c = await setup({
      ...empty,
      student,
      parent: { parentId: 'p', linkId: 'k' },
      contract: { id: 'ct' },
    })
    expect(c.step.value).toBe('finish')
  })

  it('validatsiya: sinf yoki ism yo`q bo`lsa so`rov yuborilmaydi', async () => {
    const c = await setup(empty)
    expect(await c.createStudent({ ...form, classId: '' })).toMatchObject({
      ok: false,
      kind: 'invalid',
    })
    expect(await c.createStudent({ ...form, fullName: ' a ' })).toMatchObject({ kind: 'invalid' })
    expect(api.convertStudent).not.toHaveBeenCalled()
  })
})

describe('useLeadConvert: xatolar', () => {
  beforeEach(() => Object.values(api).forEach((f) => f.mockReset()))

  it("classFull 409: ma'lumot saqlanadi, allowOverCapacity bilan qayta yuboriladi", async () => {
    const c = await setup(empty)
    api.convertStudent.mockRejectedValueOnce(
      new ApiError('CONFLICT', "Sinf to'lgan", 409, [], {
        code: 'classFull',
        capacity: 28,
        count: 28,
      }),
    )
    const first = await c.createStudent(form)
    expect(first).toMatchObject({ ok: false, kind: 'classFull' })
    expect(c.classFull.value).toEqual({ capacity: 28, count: 28 })
    expect(api.convertStudent.mock.calls[0]![1]).toMatchObject({ allowOverCapacity: false })
    expect(api.convertPreview).toHaveBeenCalledTimes(1) // doska qayta yuklanmadi

    api.convertStudent.mockResolvedValueOnce(result({ ...empty, student }))
    const second = await c.createStudent(form, true)
    expect(second.ok).toBe(true)
    expect(api.convertStudent.mock.calls[1]![1]).toMatchObject({ allowOverCapacity: true })
    expect(c.step.value).toBe('parent')
  })

  it('boshqa 409: boshqa xodim band qilgan, holat qayta yuklanadi', async () => {
    const c = await setup(empty)
    api.convertStudent.mockRejectedValue(new ApiError('CONFLICT', 'band', 409, [], undefined))
    api.convertPreview.mockResolvedValue(preview({ ...empty, student }))
    const r = await c.createStudent(form)
    expect(r).toMatchObject({ ok: false, kind: 'busy' })
    expect(c.classFull.value).toBeNull()
    // boshqa xodim o'quvchini yaratib bo'lgan: usta shu qadamdan davom etadi
    expect(c.step.value).toBe('parent')
  })

  it("boshqa xato: 'error'", async () => {
    const c = await setup(empty)
    api.convertStudent.mockRejectedValue(new ApiError('INTERNAL', 'x', 500))
    expect(await c.createStudent(form)).toMatchObject({ ok: false, kind: 'error' })
    expect(c.step.value).toBe('student')
  })

  it("mavjud o'quvchiga bog'lash", async () => {
    const c = await setup(empty)
    api.convertStudent.mockResolvedValue(result({ ...empty, student }))
    await c.linkStudent('s1')
    expect(api.convertStudent).toHaveBeenCalledWith('l1', { linkExistingStudentId: 's1' })
    expect(c.step.value).toBe('parent')
  })

  it('preview xatosi: loadError', async () => {
    api.convertPreview.mockRejectedValue(new ApiError('INTERNAL', 'x', 500))
    const c = useLeadConvert(ref('l1'), () => true)
    await c.load()
    expect(c.loadError.value).toBe(true)
  })
})
