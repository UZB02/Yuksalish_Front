import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import { parentEventsApi } from '@/api/parentEvents.api'
import type { ParentEvent, ParentEventDetail } from '@/api/types'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'
import ParentEventsPanel from './ParentEventsPanel.vue'

vi.mock('@/api/parentEvents.api', () => ({
  parentEventsApi: { list: vi.fn(), get: vi.fn(), cancel: vi.fn(), exportExcel: vi.fn() },
}))
vi.mock('@/components/parents/ParentEventModal.vue', () => ({
  default: {
    props: ['open', 'event'],
    template: '<div data-testid="modal" :data-open="open" :data-id="event?.id" />',
  },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const ev = (over: Partial<ParentEvent> = {}): ParentEvent => ({
  id: 'e1',
  kind: 'meeting',
  title: 'Ota-onalar majlisi',
  description: '',
  startsAt: '2030-12-27T05:00:00.000Z',
  endsAt: '2030-12-27T06:30:00.000Z',
  place: '204-xona',
  audience: { type: 'classes', classes: [{ id: 'c1', name: '7-A' }], students: [] },
  rsvp: true,
  rsvpUntil: null,
  status: 'active',
  createdByName: 'Karimov',
  createdAt: '2030-12-01T00:00:00.000Z',
  updatedAt: '2030-12-01T00:00:00.000Z',
  cancelledAt: null,
  answers: { yes: 1, no: 1 },
  ...over,
})
const items = [
  { parentName: 'Aliyeva M.', childName: 'Sardor', answer: 'yes' as const, at: null },
  { parentName: 'Karimov B.', childName: 'Dilshod', answer: 'no' as const, at: null },
  { parentName: 'Tursunova N.', childName: 'Malika', answer: null, at: null },
]
const detail = (over: Partial<ParentEvent> = {}): ParentEventDetail => ({
  ...ev(over),
  rsvpStats: {
    yes: 1,
    no: 1,
    noAnswer: 1,
    classes: [{ id: 'c1', name: '7-A', yes: 1, no: 1, noAnswer: 1, items }],
  },
})

const mountPanel = async () => {
  const w = mount(ParentEventsPanel, { global: { plugins: [i18n] }, attachTo: document.body })
  await flushPromises()
  return w
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.mocked(parentEventsApi.list).mockResolvedValue([ev()])
  vi.mocked(parentEventsApi.get).mockResolvedValue(detail())
  vi.mocked(parentEventsApi.cancel).mockResolvedValue(ev({ status: 'cancelled' }))
})
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
  useConfirm().settle(false)
  vi.clearAllMocks()
})

describe('ParentEventsPanel', () => {
  it("ro'yxat, statistika va javoblar", async () => {
    const w = await mountPanel()
    expect(w.get('[data-testid="event-row-e1"]').text()).toContain("1 ha · 1 yo'q")
    expect(w.get('[data-testid="event-row-e1"]').text()).toContain('27.12, 10:00')
    expect(parentEventsApi.get).toHaveBeenCalledWith('e1')
    expect(w.get('[data-testid="event-kpi-noAnswer"]').text()).toContain('1')
    expect(w.get('[data-testid="event-class-c1"]').text()).toContain('1 / 1 / 1')
    expect(w.findAll('[data-testid="event-person"]')).toHaveLength(3)
    w.unmount()
  })

  it('oy almashtirilsa qayta yuklanadi', async () => {
    const w = await mountPanel()
    const first = vi.mocked(parentEventsApi.list).mock.calls[0]![0]
    await w.get('[data-testid="month-next"]').trigger('click')
    await flushPromises()
    expect(vi.mocked(parentEventsApi.list).mock.calls[1]![0]).not.toBe(first)
  })

  it("bekor qilish tasdiq bilan; rad etilsa so'rov ketmaydi", async () => {
    const w = await mountPanel()
    await w.get('[data-testid="event-cancel"]').trigger('click')
    useConfirm().settle(false)
    await flushPromises()
    expect(parentEventsApi.cancel).not.toHaveBeenCalled()
    await w.get('[data-testid="event-cancel"]').trigger('click')
    expect(useConfirm().state.options.message).toContain('Ota-onalar majlisi')
    useConfirm().settle(true)
    await flushPromises()
    expect(parentEventsApi.cancel).toHaveBeenCalledWith('e1')
    w.unmount()
  })

  it("409 bekor qilishda: server sababi toast'da", async () => {
    vi.mocked(parentEventsApi.cancel).mockRejectedValue(
      new ApiError('CONFLICT', "Tadbir o'tib ketgan", 409),
    )
    const w = await mountPanel()
    await w.get('[data-testid="event-cancel"]').trigger('click')
    useConfirm().settle(true)
    await flushPromises()
    expect(useToast().toasts.some((x) => x.message.includes("o'tib ketgan"))).toBe(true)
    w.unmount()
  })

  it("bekor qilingan tadbirda tahrirlash/bekor tugmalari yo'q; Excel ishlaydi", async () => {
    vi.mocked(parentEventsApi.get).mockResolvedValue(detail({ status: 'cancelled' }))
    const w = await mountPanel()
    expect(w.find('[data-testid="event-edit"]').exists()).toBe(false)
    expect(w.find('[data-testid="event-cancel"]').exists()).toBe(false)
    await w.get('[data-testid="event-excel"]').trigger('click')
    expect(parentEventsApi.exportExcel).toHaveBeenCalledWith('e1')
    w.unmount()
  })

  it('tahrirlash modalni tanlangan tadbir bilan ochadi', async () => {
    const w = await mountPanel()
    await w.get('[data-testid="event-edit"]').trigger('click')
    const modal = w.get('[data-testid="modal"]')
    expect(modal.attributes('data-open')).toBe('true')
    expect(modal.attributes('data-id')).toBe('e1')
    w.unmount()
  })
})
