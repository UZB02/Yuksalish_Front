import { describe, expect, it } from 'vitest'
import { useEventForm } from './useEventForm'

const base = (f: ReturnType<typeof useEventForm>, type: 'open_day' | 'test_day') => {
  f.reset(type)
  f.form.title = '5-sinf kirish testi'
  f.form.startsAt = '2026-12-21T10:00'
}

describe('useEventForm', () => {
  it('nom va boshlanish majburiy, tugash boshlanishdan keyin bo`lishi kerak', () => {
    const f = useEventForm()
    f.reset()
    expect(f.validate()).toBe(false)
    expect(f.errors.value.title).toBe('required')
    expect(f.errors.value.startsAt).toBe('required')
    base(f, 'open_day')
    f.form.endsAt = '2026-12-21T09:00'
    expect(f.validate()).toBe(false)
    expect(f.errors.value.endsAt).toBe('order')
    f.form.endsAt = '2026-12-21T12:00'
    expect(f.validate()).toBe(true)
  })

  it('slotlar: vaqt, sig`im (1 dan) va takror tekshiriladi', () => {
    const f = useEventForm()
    base(f, 'test_day')
    f.form.slots = [
      { at: '', capacity: '8' },
      { at: '2026-12-21T10:00', capacity: '0' },
      { at: '2026-12-21T11:00', capacity: '5' },
      { at: '2026-12-21T11:00', capacity: '5' },
    ]
    expect(f.validate()).toBe(false)
    expect(f.errors.value.slots).toEqual({ 0: 'time', 1: 'capacity', 3: 'duplicate' })
    f.form.slots = [{ at: '2026-12-21T10:00', capacity: '8' }]
    expect(f.validate()).toBe(true)
  })

  it('test kuni payload: slotlar ISO, sig`im null; ochiq eshikda slotlar bo`sh', () => {
    const f = useEventForm()
    base(f, 'test_day')
    f.form.slots = [{ at: '2026-12-21T10:00', capacity: '8' }]
    f.form.targetGrades = [5, 1]
    f.form.capacity = '99'
    expect(f.validate()).toBe(true)
    const p = f.toCreatePayload()
    expect(p.type).toBe('test_day')
    expect(p.startsAt).toBe('2026-12-21T05:00:00.000Z')
    expect(p.slots).toEqual([{ at: '2026-12-21T05:00:00.000Z', capacity: 8 }])
    expect(p.capacity).toBeNull()
    expect(p.targetGrades).toEqual([1, 5])

    base(f, 'open_day')
    f.form.slots = [{ at: '2026-12-21T10:00', capacity: '8' }]
    f.form.capacity = '50'
    expect(f.validate()).toBe(true)
    const o = f.toCreatePayload()
    expect(o.slots).toEqual([])
    expect(o.capacity).toBe(50)
    f.form.capacity = 'abc'
    expect(f.validate()).toBe(false)
    expect(f.errors.value.capacity).toBe('number')
  })

  it('tahrirda `type` yuborilmaydi; addSlot oldingi slotdan 30 daqiqa keyin', () => {
    const f = useEventForm()
    base(f, 'test_day')
    f.addSlot()
    expect(f.form.slots[0]!.at).toBe('2026-12-21T10:00')
    f.addSlot()
    expect(f.form.slots[1]!.at).toBe('2026-12-21T10:30')
    f.removeSlot(0)
    expect(f.form.slots).toHaveLength(1)
    expect(f.validate()).toBe(true)
    expect('type' in f.toPatchPayload()).toBe(false)
  })
})
