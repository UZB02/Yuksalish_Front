import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import { __resetBodyLock } from '@/composables/useBodyLock'
import EventFormModal from './EventFormModal.vue'

const { update, create } = vi.hoisted(() => ({ update: vi.fn(), create: vi.fn() }))
vi.mock('@/api/admissionEvents.api', async (orig) => ({
  ...(await orig<typeof import('@/api/admissionEvents.api')>()),
  admissionEventsApi: {
    update: (...a: unknown[]) => update(...a),
    create: (...a: unknown[]) => create(...a),
  },
}))

const event = {
  id: 'e1',
  type: 'test_day' as const,
  title: '5-sinf kirish testi',
  startsAt: '2026-12-21T05:00:00.000Z',
  endsAt: null,
  place: '',
  note: '',
  capacity: null,
  slots: [{ at: '2026-12-21T05:00:00.000Z', capacity: 8, registeredCount: 3 }],
  targetGrades: [5],
  examSessionId: null,
  status: 'planned' as const,
  registeredCount: 3,
  attendedCount: 0,
  noShowCount: 0,
  createdAt: '',
}

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const body = () => document.body
const tid = (id: string) => body().querySelector<HTMLElement>(`[data-testid="${id}"]`)

function mountModal() {
  setActivePinia(createPinia())
  return mount(EventFormModal, {
    props: { open: true, event },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
}

beforeEach(() => {
  update.mockReset()
  create.mockReset()
})
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
})

describe('EventFormModal (tahrirlash)', () => {
  it('tur o`zgarmaydi, slotlar to`ldirilgan; takror slot xatosi API ga yuborilmaydi', async () => {
    const w = mountModal()
    await flushPromises()
    expect(tid('slots-box')).not.toBeNull()
    expect((tid('event-type') as HTMLSelectElement).disabled).toBe(true)
    tid('slot-add')!.click()
    await flushPromises()
    const rows = body().querySelectorAll('[data-testid="slot-row"]')
    expect(rows).toHaveLength(2)
    // Ikkinchi slotni birinchisining vaqtiga tenglashtiramiz
    const inputs = rows[1]!.querySelectorAll<HTMLInputElement>('input')
    inputs[0]!.value = '2026-12-21T10:00'
    inputs[0]!.dispatchEvent(new Event('input'))
    await flushPromises()
    tid('event-save')!.click()
    await flushPromises()
    expect(update).not.toHaveBeenCalled()
    expect(body().textContent).toContain('Bu vaqt takrorlangan')
    w.unmount()
  })

  it('saqlash: PATCH da type yo`q; server xatosi (yozilgan slotni olib tashlash) ko`rsatiladi', async () => {
    update.mockRejectedValueOnce(
      new ApiError('CONFLICT', 'x', 409, [
        { path: 'slots', message: "Yozilganlar bor slotni olib tashlab bo'lmaydi" },
      ]),
    )
    const w = mountModal()
    await flushPromises()
    tid('slot-remove')!.click()
    await flushPromises()
    tid('event-save')!.click()
    await flushPromises()
    expect(update).toHaveBeenCalledTimes(1)
    const [id, payload] = update.mock.calls[0]! as [string, Record<string, unknown>]
    expect(id).toBe('e1')
    expect('type' in payload).toBe(false)
    expect(payload.slots).toEqual([])
    expect(tid('event-error')!.textContent).toContain('olib tashlab bo')
    expect(w.emitted('saved')).toBeUndefined()
    w.unmount()
  })
})
