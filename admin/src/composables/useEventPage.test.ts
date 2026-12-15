import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { ApiError } from '@/api/errors'
import { useEventPage } from './useEventPage'

const api = vi.hoisted(() => ({
  get: vi.fn(),
  registrations: vi.fn(),
  setStatus: vi.fn(),
  moveSlot: vi.fn(),
  pushToExam: vi.fn(),
}))
vi.mock('@/api/admissionEvents.api', async (orig) => ({
  ...(await orig<typeof import('@/api/admissionEvents.api')>()),
  admissionEventsApi: api,
}))

const reg = (id: string, status: string) => ({
  id,
  leadId: `l${id}`,
  status,
  slotAt: null,
  lead: null,
})

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset())
  api.get.mockResolvedValue({ id: 'e1', status: 'planned' })
  api.registrations.mockResolvedValue({
    items: [reg('1', 'registered'), reg('2', 'attended'), reg('3', 'cancelled')],
  })
})

describe('useEventPage', () => {
  it('sanoqlar: bekor qilinmaganlar, kelganlar, imtihonga qo`shiladigan soni', async () => {
    const p = useEventPage(ref('e1'))
    await p.load()
    expect(p.activeRegs.value).toHaveLength(2)
    expect(p.pushCount(false)).toBe(2)
    expect(p.pushCount(true)).toBe(1)
    expect([...p.registeredLeadIds.value]).toEqual(['l1', 'l2'])
  })

  it('holat o`zgartirish va slot ko`chirish: API chaqiriladi, so`ng jim yangilanadi', async () => {
    api.setStatus.mockResolvedValue({})
    api.moveSlot.mockResolvedValue({})
    const p = useEventPage(ref('e1'))
    await p.load()
    await p.setStatus(p.regs.value[0]!, 'no_show')
    expect(api.setStatus).toHaveBeenCalledWith('e1', '1', 'no_show')
    await p.moveSlot(p.regs.value[0]!, '2026-12-21T06:00:00.000Z')
    expect(api.moveSlot).toHaveBeenCalledWith('e1', '1', '2026-12-21T06:00:00.000Z')
    expect(api.get).toHaveBeenCalledTimes(3)
    expect(p.busyReg.value).toBeNull()
  })

  it('xato bo`lsa chaqiruvchiga tashlanadi, band belgisi tozalanadi', async () => {
    api.setStatus.mockRejectedValue(new ApiError('CONFLICT', 'x', 409))
    const p = useEventPage(ref('e1'))
    await p.load()
    await expect(p.setStatus(p.regs.value[0]!, 'attended')).rejects.toBeInstanceOf(ApiError)
    expect(p.busyReg.value).toBeNull()
  })

  it('404 -> notFound, boshqa xato -> failed', async () => {
    api.get.mockRejectedValue(new ApiError('NOT_FOUND', 'x', 404))
    const p = useEventPage(ref('x'))
    await p.load()
    expect(p.error.value).toBe('notFound')
    api.get.mockRejectedValue(new ApiError('INTERNAL', 'x', 500))
    await p.load()
    expect(p.error.value).toBe('failed')
  })
})
