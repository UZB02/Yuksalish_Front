import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { useAuthStore } from '@/stores/auth'
import LeadProfileView from './LeadProfileView.vue'

const api = {
  get: vi.fn(),
  tasks: vi.fn(),
  activities: vi.fn(),
  changeStage: vi.fn(),
  setDocument: vi.fn(),
  setWaitlist: vi.fn(),
  clearWaitlist: vi.fn(),
  convertPreview: vi.fn(),
  messagePreview: vi.fn(),
  messageSent: vi.fn(),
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
const evApi = vi.hoisted(() => ({ list: vi.fn(), register: vi.fn() }))
vi.mock('@/api/admissionEvents.api', async (orig) => ({
  ...(await orig<typeof import('@/api/admissionEvents.api')>()),
  admissionEventsApi: {
    list: (...a: unknown[]) => evApi.list(...a),
    register: (...a: unknown[]) => evApi.register(...a),
  },
}))
vi.mock('@/api/settings.api', () => ({
  settingsApi: {
    get: vi.fn().mockResolvedValue({
      effective: {
        enabled: true,
        lostReasons: ['Qimmat'],
        documents: [
          { key: 'a', title: 'Guvohnoma', required: true },
          { key: 'b', title: 'Tabel', required: false },
        ],
        interviewCriteria: [{ key: 'speech', title: 'Nutq' }],
        messageTemplates: [{ key: 'test_day', title: 'Test kuni', text: 'x' }],
      },
    }),
  },
}))
vi.mock('@/api/academicYears.api', () => ({
  academicYearsApi: { list: vi.fn().mockResolvedValue({ items: [] }) },
}))

const lead = (over: Record<string, unknown> = {}) => ({
  id: 'l1',
  childFullName: 'Nilufar Saidova',
  birthDate: null,
  targetGrade: 4,
  targetAcademicYearId: 'y1',
  contactName: 'Gulnora',
  relation: 'mother',
  phone: '+998901234567',
  phone2: null,
  source: 'referral',
  sourceDetail: null,
  stage: 'assessment',
  createdAt: '2026-12-12T06:00:00Z',
  owner: null,
  ownerId: null,
  existingFamily: false,
  duplicateOf: null,
  examCandidateId: 'ec1',
  assessment: { score: 41, maxScore: 45, passed: true, at: '2026-12-18T07:00:00Z' },
  documents: [{ key: 'a', status: 'received', by: null, at: null }],
  interview: {
    scores: [{ key: 'speech', value: 4 }],
    total: 4,
    comment: 'yaxshi',
    by: null,
    at: null,
  },
  waitlist: { grade: 4, academicYearId: 'y1', addedAt: '2026-12-17T07:00:00Z', position: 2 },
  studentId: null,
  contractId: null,
  ...over,
})

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

async function mountView(permissions: string[]) {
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
      { path: '/leads', name: 'leads', component: stub },
      { path: '/admission-events/:id', name: 'admission-event', component: stub },
      { path: '/students/:id', name: 'student-profile', component: stub },
      { path: '/finance/contracts/:id', name: 'finance-contract', component: stub },
      { path: '/leads/:id', name: 'lead-profile', component: LeadProfileView },
    ],
  })
  await router.push('/leads/l1')
  const w = mount(
    { template: '<RouterView />' },
    { global: { plugins: [pinia, i18n, router] }, attachTo: document.body },
  )
  await flushPromises()
  return w
}

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset())
  api.get.mockResolvedValue(lead())
  api.tasks.mockResolvedValue({ items: [] })
  api.activities.mockResolvedValue({ items: [], meta: { total: 0 } })
  evApi.list.mockReset()
  evApi.register.mockReset()
})
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
})

describe('LeadProfileView: L2 bloklari', () => {
  it("kutish ro'yxati belgisi, hujjatlar, imtihon natijasi va suhbat ko'rinadi", async () => {
    const w = await mountView(['leads.view', 'leads.manage'])
    expect(w.get('[data-testid="chip-waitlist"]').text()).toContain("4-sinf, 2-o'rin")
    expect(w.get('[data-testid="docs-count"]').text()).toBe('1 / 2')
    expect(w.get('[data-testid="exam-percent"]').text()).toBe('91%')
    expect(w.get('[data-testid="exam-passed"]').text()).toBe("O'tdi")
    expect(w.get('[data-testid="interview-total"]').text()).toBe('4 / 5')
    w.unmount()
  })

  it("'Qabul qilish' tugmasi faqat leads.convert bilan; bosilsa usta preview so'raydi", async () => {
    const noConvert = await mountView(['leads.view', 'leads.manage'])
    expect(noConvert.find('[data-testid="convert"]').exists()).toBe(false)
    // "Qabul qilindi" bosqich tugmasi o'chiq
    expect(noConvert.get('[data-testid="stage-won"]').attributes('disabled')).toBeDefined()
    noConvert.unmount()

    api.convertPreview.mockResolvedValue(new Promise(() => {}))
    const w = await mountView(['leads.view', 'leads.manage', 'leads.convert'])
    await w.get('[data-testid="convert"]').trigger('click')
    await flushPromises()
    expect(api.convertPreview).toHaveBeenCalledWith('l1')
    w.unmount()
  })

  it('bosqichlar chizig`ida "Qabul qilindi" (leads.convert) ustani ochadi, bosqichni o`zgartirmaydi', async () => {
    api.convertPreview.mockResolvedValue(new Promise(() => {}))
    const w = await mountView(['leads.view', 'leads.manage', 'leads.convert'])
    expect(w.get('[data-testid="stage-won"]').attributes('disabled')).toBeUndefined()
    await w.get('[data-testid="stage-won"]').trigger('click')
    await flushPromises()
    expect(api.convertPreview).toHaveBeenCalledTimes(1)
    expect(api.changeStage).not.toHaveBeenCalled()
    w.unmount()
  })

  it('hujjat holati o`zgarsa API chaqiriladi va lid yangilanadi', async () => {
    api.setDocument.mockResolvedValue(
      lead({
        documents: [
          { key: 'a', status: 'received' },
          { key: 'b', status: 'received' },
        ],
      }),
    )
    const w = await mountView(['leads.view', 'leads.manage'])
    await w.get('[data-testid="doc-b"]').setValue('received')
    await flushPromises()
    expect(api.setDocument).toHaveBeenCalledWith('l1', 'b', 'received')
    expect(w.get('[data-testid="docs-count"]').text()).toBe('2 / 2')
    w.unmount()
  })

  it("yopiq (qabul qilingan) lidda imtihonga yozish / suhbat baholash taklif qilinmaydi; o'quvchiga havola bor", async () => {
    api.get.mockResolvedValue(
      lead({
        stage: 'won',
        examCandidateId: null,
        assessment: null,
        interview: null,
        studentId: 's1',
        waitlist: null,
      }),
    )
    const w = await mountView(['leads.view', 'leads.manage', 'leads.convert'])
    expect(w.find('[data-testid="exam-enroll"]').exists()).toBe(false)
    expect(w.find('[data-testid="interview-edit"]').exists()).toBe(false)
    expect(w.find('[data-testid="convert"]').exists()).toBe(false)
    expect(w.find('[data-testid="link-student"]').exists()).toBe(true)
    w.unmount()
  })
})

describe('LeadProfileView: xabar yuborish (L4)', () => {
  it("'Xabar yuborish' faqat leads.manage bilan ko'rinadi", async () => {
    const view = await mountView(['leads.view'])
    expect(view.find('[data-testid="message-open"]').exists()).toBe(false)
    view.unmount()
    const w = await mountView(['leads.view', 'leads.manage'])
    expect(w.find('[data-testid="message-open"]').exists()).toBe(true)
  })

  it("oyna ochiladi, shablon ko'rinishi yuklanadi; nusxalangach faoliyat qayta yuklanadi", async () => {
    api.messagePreview.mockResolvedValue({
      template: { key: 'test_day', title: 'Test kuni' },
      text: 'Salom, Gulnora!',
      missing: [],
      telegramUrl: null,
      variables: {},
    })
    api.messageSent.mockResolvedValue({ id: 'a1' })
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
    const w = await mountView(['leads.view', 'leads.manage'])
    await w.get('[data-testid="message-open"]').trigger('click')
    await flushPromises()
    expect(api.messagePreview).toHaveBeenCalledWith('l1', 'test_day')
    const before = api.activities.mock.calls.length
    document.body.querySelector<HTMLElement>('[data-testid="message-copy"]')!.click()
    await flushPromises()
    expect(api.messageSent).toHaveBeenCalledWith('l1', { template: 'test_day', channel: 'copy' })
    expect(api.activities.mock.calls.length).toBeGreaterThan(before)
  })
})

describe('LeadProfileView: tadbirlar bloki (L3)', () => {
  const regEvent = (over: Record<string, unknown> = {}) => ({
    registrationId: 'r1',
    eventId: 'e1',
    title: '5-sinf kirish testi',
    type: 'test_day',
    startsAt: '2026-12-21T05:00:00.000Z',
    place: '3-qavat',
    slotAt: '2026-12-21T06:00:00.000Z',
    status: 'registered',
    eventStatus: 'planned',
    ...over,
  })
  const upcoming = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    type: 'open_day',
    title: `Tadbir ${id}`,
    startsAt: '2099-12-28T06:00:00.000Z',
    endsAt: null,
    place: '',
    capacity: 50,
    slots: [],
    status: 'planned',
    registeredCount: 3,
    ...over,
  })

  it('yozilishlar: nomi, turi, Toshkent vaqti, slot, holat va tadbirga havola', async () => {
    api.get.mockResolvedValue(
      lead({
        events: [
          regEvent(),
          regEvent({
            registrationId: 'r2',
            eventId: 'e2',
            title: 'Bekor',
            eventStatus: 'cancelled',
          }),
        ],
      }),
    )
    const w = await mountView(['leads.view', 'leads.manage'])
    const rows = w.findAll('[data-testid="lead-event"]')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('5-sinf kirish testi')
    expect(rows[0]!.text()).toContain('Test kuni')
    expect(rows[0]!.text()).toContain('21-dek · 10:00')
    expect(rows[0]!.text()).toContain('Slot 11:00')
    expect(rows[0]!.get('[data-testid="lead-event-status"]').text()).toBe('Yozilgan')
    expect(rows[0]!.get('a').attributes('href')).toBe('/admission-events/e1')
    // Tadbir bekor qilingan: yozilish holati o'rniga "Bekor qilingan"
    expect(rows[1]!.get('[data-testid="lead-event-status"]').text()).toBe('Bekor qilingan')
    w.unmount()
  })

  it('"Tadbirga yozish" faqat leads.manage va ochiq lidda', async () => {
    api.get.mockResolvedValue(lead({ events: [] }))
    const w = await mountView(['leads.view', 'leads.manage'])
    expect(w.find('[data-testid="events-none"]').exists()).toBe(true)
    expect(w.find('[data-testid="events-register"]').exists()).toBe(true)
    w.unmount()
    const ro = await mountView(['leads.view'])
    expect(ro.find('[data-testid="events-register"]').exists()).toBe(false)
    ro.unmount()
    api.get.mockResolvedValue(lead({ stage: 'lost', events: [] }))
    const closed = await mountView(['leads.view', 'leads.manage'])
    expect(closed.find('[data-testid="events-register"]').exists()).toBe(false)
    closed.unmount()
  })

  it('tadbirga yozish: slot majburiy, 409 xabari ko`rinadi; muvaffaqiyatda lid yangilanadi', async () => {
    api.get.mockResolvedValue(lead({ events: [regEvent({ eventId: 'e1' })] }))
    evApi.list.mockResolvedValue({
      items: [
        upcoming('e1'),
        upcoming('e3', {
          type: 'trial_lesson',
          slots: [{ at: '2099-12-28T06:30:00.000Z', capacity: 8, registeredCount: 2 }],
        }),
      ],
    })
    evApi.register
      .mockRejectedValueOnce(
        new ApiError('CONFLICT', 'x', 409, [{ path: 'slotAt', message: 'Slot toldi' }]),
      )
      .mockResolvedValueOnce({ registered: [{}], skipped: [], event: {} })
    const w = await mountView(['leads.view', 'leads.manage'])
    const getCalls = api.get.mock.calls.length
    await w.get('[data-testid="events-register"]').trigger('click')
    await flushPromises()
    const opts = [...document.body.querySelectorAll<HTMLButtonElement>('[data-testid="reg-event"]')]
    expect(opts).toHaveLength(2)
    // e1 ga allaqachon yozilgan
    expect(opts[0]!.disabled).toBe(true)
    const submit = () =>
      document.body.querySelector<HTMLButtonElement>('[data-testid="reg-submit"]')!
    expect(submit().disabled).toBe(true)
    opts[1]!.click()
    await flushPromises()
    // Slotli tadbir: slot tanlanmaguncha yuborib bo'lmaydi
    expect(submit().disabled).toBe(true)
    const sel = document.body.querySelector<HTMLSelectElement>('[data-testid="reg-slot"]')!
    sel.value = '2099-12-28T06:30:00.000Z'
    sel.dispatchEvent(new Event('change'))
    await flushPromises()
    submit().click()
    await flushPromises()
    expect(evApi.register).toHaveBeenCalledWith('e3', {
      leadIds: ['l1'],
      slotAt: '2099-12-28T06:30:00.000Z',
    })
    expect(document.body.querySelector('[data-testid="reg-error"]')!.textContent).toContain(
      'Slot toldi',
    )
    submit().click()
    await flushPromises()
    expect(evApi.register).toHaveBeenCalledTimes(2)
    expect(document.body.querySelector('[data-testid="reg-submit"]')).toBeNull()
    expect(api.get.mock.calls.length).toBeGreaterThan(getCalls)
    w.unmount()
  })
})
