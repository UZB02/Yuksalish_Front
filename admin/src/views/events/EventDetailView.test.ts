import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { useConfirm } from '@/composables/useConfirm'
import { useAuthStore } from '@/stores/auth'
import EventDetailView from './EventDetailView.vue'

const { ev, leadsList, duplicates, listSessions } = vi.hoisted(() => ({
  ev: {
    get: vi.fn(),
    registrations: vi.fn(),
    setStatus: vi.fn(),
    moveSlot: vi.fn(),
    cancel: vi.fn(),
    done: vi.fn(),
    register: vi.fn(),
    walkIn: vi.fn(),
    setExamSession: vi.fn(),
    pushToExam: vi.fn(),
  },
  leadsList: vi.fn(),
  duplicates: vi.fn(),
  listSessions: vi.fn(),
}))

function proxy(t: Record<string, unknown>) {
  return new Proxy(
    {},
    {
      get:
        (_t, k: string) =>
        (...a: unknown[]) =>
          (t[k] as (...x: unknown[]) => unknown)(...a),
    },
  )
}
vi.mock('@/api/admissionEvents.api', async (orig) => ({
  ...(await orig<typeof import('@/api/admissionEvents.api')>()),
  admissionEventsApi: proxy(ev),
}))
vi.mock('@/api/leads.api', async (orig) => ({
  ...(await orig<typeof import('@/api/leads.api')>()),
  leadsApi: proxy({ list: leadsList, duplicates }),
}))
vi.mock('@/api/exams.api', () => ({
  examsApi: { listSessions: (...a: unknown[]) => listSessions(...a) },
}))
vi.mock('@/api/academicYears.api', () => ({
  academicYearsApi: { list: vi.fn().mockResolvedValue({ items: [] }) },
}))

const event = (over: Record<string, unknown> = {}) => ({
  id: 'e1',
  type: 'test_day',
  title: '5-sinf kirish testi',
  startsAt: '2026-12-21T05:00:00.000Z',
  endsAt: null,
  place: '3-qavat',
  note: '',
  capacity: null,
  slots: [
    { at: '2026-12-21T05:00:00.000Z', capacity: 2, registeredCount: 2 },
    { at: '2026-12-21T06:00:00.000Z', capacity: 8, registeredCount: 1 },
  ],
  targetGrades: [5],
  examSessionId: null,
  status: 'planned',
  registeredCount: 3,
  attendedCount: 1,
  noShowCount: 0,
  createdAt: '',
  ...over,
})
const reg = (id: string, status: string, over: Record<string, unknown> = {}) => ({
  id: `r${id}`,
  eventId: 'e1',
  leadId: `l${id}`,
  slotAt: '2026-12-21T05:00:00.000Z',
  status,
  attendedAt: null,
  taskId: null,
  createdAt: '',
  lead: {
    id: `l${id}`,
    childFullName: `Bola ${id}`,
    contactName: `Ota ${id}`,
    relation: 'mother',
    phone: '+998 91 *** ** 33',
    targetGrade: 5,
    stage: 'new',
    hasExamCandidate: false,
  },
  ...over,
})

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

async function mountView(permissions = ['leads.view', 'leads.manage']) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('tok', {
    id: 'u',
    fullName: 'U',
    username: 'u',
    role: 'school_admin',
    schoolId: 's',
    permissions,
    isActive: true,
    lastLoginAt: null,
    createdAt: '',
  })
  const stub = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/admission-events', name: 'admission-events', component: stub },
      { path: '/leads/:id', name: 'lead-profile', component: stub },
      { path: '/admission-events/:id', name: 'admission-event', component: EventDetailView },
    ],
  })
  await router.push('/admission-events/e1')
  const w = mount(
    { template: '<RouterView />' },
    { global: { plugins: [pinia, i18n, router] }, attachTo: document.body },
  )
  await flushPromises()
  return w
}

const body = () => document.body
const byTid = (id: string) => body().querySelector<HTMLElement>(`[data-testid="${id}"]`)

beforeEach(() => {
  ;[...Object.values(ev), leadsList, duplicates, listSessions].forEach((f) => f.mockReset())
  ev.get.mockResolvedValue(event())
  ev.registrations.mockResolvedValue({
    items: [reg('1', 'attended'), reg('2', 'registered'), reg('3', 'cancelled')],
  })
  listSessions.mockResolvedValue({ items: [], meta: { total: 0 } })
  duplicates.mockResolvedValue({ items: [], existingFamily: false, existingFamilyStudents: 0 })
})
afterEach(() => {
  useConfirm().settle(false)
  document.body.innerHTML = ''
  __resetBodyLock()
})

describe('EventDetailView', () => {
  it('sarlavha, Toshkent vaqti, slot sanoqlari va ishtirokchilar jadvali', async () => {
    const w = await mountView()
    expect(w.get('[data-testid="event-head"]').text()).toContain('5-sinf kirish testi')
    expect(w.get('[data-testid="event-head"]').text()).toContain('21-dek, dushanba · 10:00')
    expect(w.findAll('[data-testid="slot-stat"]')).toHaveLength(2)
    expect(w.findAll('[data-testid="reg-row"]')).toHaveLength(3)
    // Bekor qilingan qatorda holat menyusi yo'q, faqat belgi
    expect(w.findAll('[data-testid="reg-menu"]')).toHaveLength(2)
    w.unmount()
  })

  it('holat menyusi: "Keldi" API ni chaqiradi va ro`yxatni yangilaydi', async () => {
    ev.setStatus.mockResolvedValue({})
    const w = await mountView()
    await w.findAll('[data-testid="reg-menu"]')[1]!.trigger('click')
    await flushPromises()
    byTid('menu-item-attended')!.click()
    await flushPromises()
    expect(ev.setStatus).toHaveBeenCalledWith('e1', 'r2', 'attended')
    expect(ev.get).toHaveBeenCalledTimes(2)
    w.unmount()
  })

  it('slotni ko`chirish: to`la slot tanlab bo`lmaydi, saqlanganda moveSlot chaqiriladi', async () => {
    ev.moveSlot.mockResolvedValue({})
    const w = await mountView()
    await w.findAll('[data-testid="reg-menu"]')[1]!.trigger('click')
    await flushPromises()
    byTid('menu-item-move')!.click()
    await flushPromises()
    expect(byTid('move-slot')).not.toBeNull()
    // Hozirgi slot (to'la) o'zi tanlangan: o'zgarmagan bo'lsa saqlash o'chiq
    expect(byTid('move-save')!.hasAttribute('disabled')).toBe(true)
    w.unmount()
  })

  it('bekor qilish tasdiq so`raydi; rad etilsa API chaqirilmaydi, tasdiqlansa chaqiriladi', async () => {
    ev.cancel.mockResolvedValue({
      event: event({ status: 'cancelled' }),
      cancelledRegistrations: 2,
    })
    const w = await mountView()
    const confirm = useConfirm()
    await w.get('[data-testid="event-cancel"]').trigger('click')
    expect(confirm.state.open).toBe(true)
    expect(confirm.state.options.variant).toBe('danger')
    expect(confirm.state.options.message).toContain('2 ta')
    confirm.settle(false)
    await flushPromises()
    expect(ev.cancel).not.toHaveBeenCalled()

    await w.get('[data-testid="event-cancel"]').trigger('click')
    confirm.settle(true)
    await flushPromises()
    expect(ev.cancel).toHaveBeenCalledWith('e1')
    expect(w.get('[data-testid="event-status"]').text()).toBe('Bekor qilingan')
    // Bekor qilingan tadbirda amallar yo'q
    expect(w.find('[data-testid="event-cancel"]').exists()).toBe(false)
    expect(w.find('[data-testid="add-leads"]').exists()).toBe(false)
    w.unmount()
  })

  it('yakunlash tasdiqida qolganlar "kelmadi" bo`lishi aytiladi', async () => {
    ev.done.mockResolvedValue({ event: event({ status: 'done' }), noShowMarked: 1 })
    const w = await mountView()
    const confirm = useConfirm()
    await w.get('[data-testid="event-finish"]').trigger('click')
    expect(confirm.state.options.message).toContain('1 ta')
    expect(confirm.state.options.message).toContain('Kelmadi')
    confirm.settle(true)
    await flushPromises()
    expect(ev.done).toHaveBeenCalledWith('e1')
    expect(w.get('[data-testid="event-status"]').text()).toBe('Yakunlangan')
    w.unmount()
  })

  it('ruxsat: leads.manage yo`q bo`lsa boshqaruv tugmalari va menyu yo`q', async () => {
    const w = await mountView(['leads.view'])
    expect(w.find('[data-testid="event-edit"]').exists()).toBe(false)
    expect(w.find('[data-testid="add-leads"]').exists()).toBe(false)
    expect(w.find('[data-testid="walk-in"]').exists()).toBe(false)
    expect(w.find('[data-testid="reg-menu"]').exists()).toBe(false)
    expect(w.find('[data-testid="push-to-exam"]').exists()).toBe(false)
    w.unmount()
  })

  it('lid qo`shish: sig`im 409 xabari ko`rsatiladi, tanlov saqlanadi', async () => {
    leadsList.mockResolvedValue({
      items: [
        {
          id: 'a',
          childFullName: 'Aziza',
          contactName: 'Ona',
          phone: '+998 90 *** ** 12',
          stage: 'new',
        },
        { id: 'l2', childFullName: 'Yozilgan', contactName: '', phone: '', stage: 'new' },
        { id: 'z', childFullName: 'Rad', contactName: '', phone: '', stage: 'lost' },
      ],
      meta: { total: 3 },
    })
    ev.register.mockRejectedValue(
      new ApiError('CONFLICT', 'Sig‘im yetmaydi', 409, [
        { path: 'slotAt', message: 'Slotda 0 joy qoldi' },
      ]),
    )
    const w = await mountView()
    await w.get('[data-testid="add-leads"]').trigger('click')
    await flushPromises()
    const boxes = [...body().querySelectorAll<HTMLInputElement>('[data-testid="add-lead"]')]
    expect(boxes).toHaveLength(3)
    // Yozilgan va yopiq lid tanlanmaydi
    expect(boxes[1]!.disabled).toBe(true)
    expect(boxes[2]!.disabled).toBe(true)
    boxes[0]!.click()
    await flushPromises()
    // Slot tanlanmaguncha yuborib bo'lmaydi
    expect(byTid('add-submit')!.hasAttribute('disabled')).toBe(true)
    const slotSel = byTid('add-slot')!
    expect(slotSel).not.toBeNull()
    w.unmount()
  })

  it("lid qo'shish (slotsiz): 409 sig'im xabari modalda qoladi; muvaffaqiyatda toast va yangilanish", async () => {
    ev.get.mockResolvedValue(event({ type: 'open_day', slots: [], capacity: 3 }))
    leadsList.mockResolvedValue({
      items: [
        {
          id: 'a',
          childFullName: 'Aziza',
          contactName: 'Ona',
          phone: '+998 90 *** ** 12',
          stage: 'new',
        },
        { id: 'b', childFullName: 'Bobur', contactName: '', phone: '', stage: 'contacted' },
      ],
      meta: { total: 2 },
    })
    ev.register
      .mockRejectedValueOnce(
        new ApiError('CONFLICT', 'Sig\u2018im yetmaydi', 409, [
          { path: 'leadIds', message: 'Joy qolmadi: 1 ta' },
        ]),
      )
      .mockResolvedValueOnce({ registered: [{}, {}], skipped: [], event: event() })
    const w = await mountView()
    await w.get('[data-testid="add-leads"]').trigger('click')
    await flushPromises()
    const boxes = [...body().querySelectorAll<HTMLInputElement>('[data-testid="add-lead"]')]
    boxes[0]!.click()
    boxes[1]!.click()
    await flushPromises()
    expect(byTid('add-count')!.textContent).toContain('2')
    byTid('add-submit')!.click()
    await flushPromises()
    expect(ev.register).toHaveBeenCalledWith('e1', { leadIds: ['a', 'b'], slotAt: undefined })
    expect(byTid('add-error')!.textContent).toContain('Joy qolmadi')
    // Tanlov saqlanadi, qayta urinish mumkin
    expect(byTid('add-count')!.textContent).toContain('2')
    byTid('add-submit')!.click()
    await flushPromises()
    expect(ev.register).toHaveBeenCalledTimes(2)
    expect(byTid('add-submit')).toBeNull()
    w.unmount()
  })

  it('imtihon: sessiya bog`lanmaguncha "Imtihonga qo`shish" o`chiq; bog`langach natija modalda', async () => {
    ev.get.mockResolvedValue(event({ examSessionId: 's1' }))
    listSessions.mockResolvedValue({
      items: [
        {
          id: 's1',
          title: 'Kirish 5-sinf',
          status: 'scheduled',
          scheduledStart: '2026-12-21T05:00:00Z',
        },
      ],
      meta: { total: 1 },
    })
    ev.pushToExam.mockResolvedValue({
      examSessionId: 's1',
      added: 2,
      skipped: 1,
      total: 3,
      candidatesCreated: 1,
      skippedLeads: [{ leadId: 'l9', childFullName: 'Rad etilgan', reason: 'Lid rad etilgan' }],
      errors: [{ leadId: 'l8', childFullName: 'Xatoli', message: 'Nomzod yaratilmadi' }],
    })
    const w = await mountView()
    expect(w.get('[data-testid="exam-linked"]').text()).toBe('Kirish 5-sinf')
    // Bekor qilinmaganlar: 2 (attended + registered)
    expect(w.get('[data-testid="push-to-exam"]').text()).toContain('(2)')
    await w.get('[data-testid="push-attended-only"]').setValue(true)
    expect(w.get('[data-testid="push-to-exam"]').text()).toContain('(1)')
    await w.get('[data-testid="push-to-exam"]').trigger('click')
    await flushPromises()
    expect(ev.pushToExam).toHaveBeenCalledWith('e1', true)
    expect(byTid('push-added')!.textContent).toBe('2')
    expect(byTid('push-skipped')!.textContent).toBe('1')
    expect(byTid('push-created')!.textContent).toContain('1 ta')
    expect(byTid('push-skipped-leads')!.textContent).toContain('Rad etilgan')
    expect(byTid('push-errors')!.textContent).toContain('Nomzod yaratilmadi')
    w.unmount()
  })

  it('imtihon sessiyasi bog`lanmagan: tugma o`chiq va izoh bor; ochiq eshikda panel yo`q', async () => {
    const w = await mountView()
    expect(w.get('[data-testid="push-to-exam"]').attributes('disabled')).toBeDefined()
    expect(w.find('[data-testid="exam-none"]').exists()).toBe(true)
    w.unmount()
    ev.get.mockResolvedValue(event({ type: 'open_day', slots: [], capacity: 50 }))
    const w2 = await mountView()
    expect(w2.find('[data-testid="exam-panel"]').exists()).toBe(false)
    expect(w2.find('[data-testid="regs-table"] th:nth-child(4)').text()).not.toBe('Slot')
    w2.unmount()
  })

  it('"Kelib qoldi": takror 409 da ogohlantirish chiqadi, force bilan qayta yuboriladi', async () => {
    ev.get.mockResolvedValue(event({ type: 'open_day', slots: [], capacity: null }))
    const dup = {
      id: 'l5',
      childFullName: 'Aziza Karimova',
      phone: '+998 90 *** ** 12',
      stage: 'new',
      ownerId: null,
      ownerName: 'Dilnoza',
      createdAt: '',
      similarName: true,
      canOpen: true,
    }
    ev.walkIn
      .mockRejectedValueOnce(new ApiError('CONFLICT', 'Takror', 409, [], { duplicates: [dup] }))
      .mockResolvedValueOnce({ lead: { id: 'new1' }, registration: {}, event: event() })
    const w = await mountView()
    await w.get('[data-testid="walk-in"]').trigger('click')
    await flushPromises()
    const phone = byTid('lead-phone') as HTMLInputElement
    phone.value = '+998901234512'
    phone.dispatchEvent(new Event('input'))
    const child = byTid('lead-child') as HTMLInputElement
    child.value = 'Aziza Karimova'
    child.dispatchEvent(new Event('input'))
    await flushPromises()
    byTid('walkin-save')!.click()
    await flushPromises()
    expect(ev.walkIn).toHaveBeenCalledTimes(1)
    const first = ev.walkIn.mock.calls[0]![1] as Record<string, unknown>
    expect(first.force).toBe(false)
    expect('source' in first).toBe(false)
    expect(byTid('dup-warning')).not.toBeNull()
    byTid('dup-continue')!.click()
    await flushPromises()
    byTid('walkin-save')!.click()
    await flushPromises()
    expect(ev.walkIn).toHaveBeenCalledTimes(2)
    expect((ev.walkIn.mock.calls[1]![1] as Record<string, unknown>).force).toBe(true)
    w.unmount()
  })

  it('tadbir topilmasa (404) xabar chiqadi', async () => {
    ev.get.mockRejectedValue(new ApiError('NOT_FOUND', 'Tadbir topilmadi', 404))
    const w = await mountView()
    expect(w.get('[data-testid="event-error"]').text()).toContain('topilmadi')
    w.unmount()
  })
})
