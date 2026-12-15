import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { ApiError } from '@/api/errors'
import { useNewLead } from './useNewLead'

const duplicates = vi.fn()
const create = vi.fn()
const addTask = vi.fn()
vi.mock('@/api/leads.api', async (orig) => ({
  ...(await orig<typeof import('@/api/leads.api')>()),
  leadsApi: {
    duplicates: (...a: unknown[]) => duplicates(...a),
    create: (...a: unknown[]) => create(...a),
    addTask: (...a: unknown[]) => addTask(...a),
  },
}))

const dupItem = (similar: boolean) => ({
  id: 'l9',
  childFullName: 'Aziza Karimova',
  phone: '+998 90 *** ** 12',
  stage: 'new',
  ownerId: null,
  ownerName: 'Dilnoza N.',
  createdAt: '',
  similarName: similar,
  canOpen: true,
})

function make() {
  const scope = effectScope()
  const nl = scope.run(() => useNewLead())!
  return { nl, scope }
}

describe('useNewLead: takror ogohlantirishi', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    duplicates.mockReset()
    create.mockReset()
    addTask.mockReset()
  })
  afterEach(() => vi.useRealTimers())

  it('telefon kiritilgach debounce bilan /duplicates chaqiriladi; qisqa telefonda chaqirilmaydi', async () => {
    duplicates.mockResolvedValue({
      items: [dupItem(true)],
      existingFamily: false,
      existingFamilyStudents: 0,
    })
    const { nl } = make()
    nl.form.phone = '+998 90 1'
    await nextTick()
    vi.advanceTimersByTime(600)
    expect(duplicates).not.toHaveBeenCalled()
    nl.form.phone = '+998 90 123 45 12'
    nl.form.childFullName = 'Aziza Karimova'
    await nextTick()
    vi.advanceTimersByTime(100)
    expect(duplicates).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(500)
    expect(duplicates).toHaveBeenCalledTimes(1)
    expect(duplicates).toHaveBeenCalledWith('+998 90 123 45 12', 'Aziza Karimova')
    expect(nl.showDuplicateWarning.value).toBe(true)
  })

  it('boshqa ism (aka-uka): faqat oddiy eslatma, ogohlantirish emas', async () => {
    duplicates.mockResolvedValue({
      items: [dupItem(false)],
      existingFamily: true,
      existingFamilyStudents: 1,
    })
    const { nl } = make()
    nl.form.phone = '+998 90 123 45 12'
    await nextTick()
    await vi.advanceTimersByTimeAsync(600)
    expect(nl.showDuplicateWarning.value).toBe(false)
    expect(nl.showSiblingNote.value).toBe(true)
    expect(nl.existingFamily.value).toBe(true)
  })

  it('409 takror: "duplicate" holati; "davom etish" dan keyin force=true yuboriladi', async () => {
    const { nl } = make()
    nl.form.phone = '+998 90 123 45 12'
    nl.form.childFullName = 'Aziza Karimova'
    duplicates.mockResolvedValue({ items: [], existingFamily: false, existingFamilyStudents: 0 })
    create.mockRejectedValueOnce(
      new ApiError('CONFLICT', 'x', 409, [], { duplicates: [dupItem(true)] }),
    )
    expect((await nl.submit()).status).toBe('duplicate')
    expect(create.mock.calls[0]![0].force).toBe(false)
    expect(nl.showDuplicateWarning.value).toBe(true)

    nl.continueAnyway()
    expect(nl.showDuplicateWarning.value).toBe(false)
    create.mockResolvedValueOnce({ id: 'new1' })
    const r = await nl.submit()
    expect(r).toEqual({ status: 'created', id: 'new1', taskFailed: false })
    expect(create.mock.calls[1]![0].force).toBe(true)
  })

  it('birinchi vazifa yaratilgan lidga ISO muddat bilan qo`shiladi; xatosi lidni bekor qilmaydi', async () => {
    const { nl } = make()
    nl.form.phone = '+998 90 123 45 12'
    nl.form.childFullName = 'Aziza'
    nl.form.taskEnabled = true
    nl.form.taskDueAt = '2027-01-10T10:00'
    create.mockResolvedValue({ id: 'n2' })
    addTask.mockResolvedValue({})
    await nl.submit()
    expect(addTask).toHaveBeenCalledWith(
      'n2',
      expect.objectContaining({ type: 'call', dueAt: new Date('2027-01-10T10:00').toISOString() }),
    )
    addTask.mockRejectedValue(new Error('x'))
    const r = await nl.submit()
    expect(r).toMatchObject({ status: 'created', taskFailed: true })
  })

  it('majburiy maydonlar to`ldirilmasa so`rov yuborilmaydi', async () => {
    const { nl } = make()
    expect((await nl.submit()).status).toBe('invalid')
    expect(create).not.toHaveBeenCalled()
    expect(nl.errors.value.phone).toBeTruthy()
  })
})
