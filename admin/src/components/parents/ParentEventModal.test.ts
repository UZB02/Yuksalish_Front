import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { classesApi } from '@/api/classes.api'
import { ApiError } from '@/api/errors'
import { parentEventsApi } from '@/api/parentEvents.api'
import type { ParentEvent, Role } from '@/api/types'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { useAuthStore } from '@/stores/auth'
import ParentEventModal from './ParentEventModal.vue'

vi.mock('@/api/classes.api', () => ({ classesApi: { list: vi.fn() } }))
vi.mock('@/api/students.api', () => ({ studentsApi: { list: vi.fn() } }))
vi.mock('@/api/parentEvents.api', () => ({
  parentEventsApi: { create: vi.fn(), update: vi.fn() },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const classes = [{ id: 'c1', name: '7-A', homeroomTeacherId: 'u1', isArchived: false }]

const loginAs = (role: Role, permissions: string[]) => {
  useAuthStore().user = { id: 'u1', role, permissions } as never
}
const el = <T extends HTMLElement = HTMLInputElement>(id: string) =>
  document.body.querySelector(`[data-testid="${id}"]`) as T
/** data-testid BaseInput ichidagi input'ga tushadi */
async function set(id: string, value: string) {
  const i = el(id)
  i.value = value
  i.dispatchEvent(new Event('input'))
  await flushPromises()
}
const submit = async () => {
  el('event-submit').click()
  await flushPromises()
}
async function mountModal(event?: ParentEvent) {
  const w = mount(ParentEventModal, {
    props: { open: true, event },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  await flushPromises()
  return w
}
async function fill(start = '10:00', end = '11:30') {
  await set('event-title', 'Majlis')
  await set('event-date', '2030-12-27')
  await set('event-start', start)
  await set('event-end', end)
}

beforeEach(() => {
  setActivePinia(createPinia())
  loginAs('school_admin', ['parents.announce'])
  vi.mocked(classesApi.list).mockResolvedValue({
    items: classes as never,
    meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
  })
  vi.mocked(parentEventsApi.create).mockResolvedValue({ id: 'n' } as never)
  vi.mocked(parentEventsApi.update).mockResolvedValue({ id: 'e1' } as never)
})
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
  vi.clearAllMocks()
})

describe('ParentEventModal', () => {
  it('tugash boshlanishdan keyin, muddat boshlanishdan kech emas', async () => {
    await mountModal()
    await fill('10:00', '09:00')
    await set('event-rsvp-until', '2030-12-27T12:00')
    await submit()
    expect(document.body.textContent).toContain('Tugash vaqti boshlanishdan keyin')
    expect(document.body.textContent).toContain('Javob muddati tadbir boshlanishidan kech')
    expect(parentEventsApi.create).not.toHaveBeenCalled()
  })

  it('auditoriya tanlanmasa yaratilmaydi', async () => {
    loginAs('teacher', ['parents.announce.class'])
    vi.mocked(classesApi.list).mockResolvedValue({
      items: [...classes, { ...classes[0]!, id: 'c2', name: '7-B' }] as never,
      meta: { page: 1, limit: 100, total: 2, totalPages: 1 },
    })
    await mountModal()
    await fill()
    await submit()
    expect(document.body.textContent).toContain('Kimga yuborilishini tanlang')
    expect(parentEventsApi.create).not.toHaveBeenCalled()
  })

  it('yaratish: Toshkent ofsetli vaqt va butun maktab', async () => {
    const w = await mountModal()
    await fill()
    await submit()
    expect(parentEventsApi.create).toHaveBeenCalledWith({
      kind: 'meeting',
      title: 'Majlis',
      description: '',
      startsAt: '2030-12-27T10:00:00+05:00',
      endsAt: '2030-12-27T11:30:00+05:00',
      place: '',
      audience: { type: 'school' },
      rsvp: true,
      rsvpUntil: null,
    })
    expect(w.emitted('saved')).toHaveLength(1)
  })

  it.each([
    ['RATE_LIMITED', 429, "Bir kunda ko'pi bilan 10 ta tadbir yaratish mumkin"],
    ['CONFLICT', 409, "Tadbir o'tib ketgan"],
  ] as const)('%s: serverning aniq xabari', async (code, status, message) => {
    vi.mocked(parentEventsApi.create).mockRejectedValue(new ApiError(code, message, status))
    await mountModal()
    await fill()
    await submit()
    expect(el('event-error').textContent).toContain(message)
  })

  it("tahrirlash: faqat o'zgargan maydonlar PATCH qilinadi", async () => {
    await mountModal({
      id: 'e1',
      kind: 'meeting',
      title: 'Majlis',
      description: '',
      startsAt: '2030-12-27T05:00:00.000Z',
      endsAt: '2030-12-27T06:30:00.000Z',
      place: '',
      audience: { type: 'classes', classes: [{ id: 'c1', name: '7-A' }], students: [] },
      rsvp: true,
      rsvpUntil: null,
      status: 'active',
    } as unknown as ParentEvent)
    expect(el('event-start').value).toBe('10:00')
    await set('event-place', '204-xona')
    await submit()
    expect(parentEventsApi.update).toHaveBeenCalledWith('e1', { place: '204-xona' })
  })
})
