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

const api = vi.hoisted(() => ({
  get: vi.fn(),
  tasks: vi.fn(),
  activities: vi.fn(),
  purge: vi.fn(),
  update: vi.fn(),
}))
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
vi.mock('@/api/admissionEvents.api', async (orig) => ({
  ...(await orig<typeof import('@/api/admissionEvents.api')>()),
  admissionEventsApi: { list: vi.fn().mockResolvedValue({ items: [] }), register: vi.fn() },
}))
vi.mock('@/api/settings.api', () => ({
  settingsApi: {
    get: vi.fn().mockResolvedValue({
      effective: {
        enabled: true,
        lostReasons: ['Qimmat'],
        documents: [{ key: 'a', title: 'Guvohnoma', required: true }],
        interviewCriteria: [],
        messageTemplates: [],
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
  targetAcademicYearId: null,
  contactName: 'Gulnora',
  relation: 'mother',
  phone: '+998901234567',
  phone2: null,
  source: 'referral',
  sourceDetail: null,
  stage: 'lost',
  lostReason: 'Qimmat',
  lostNote: '',
  createdAt: '2026-12-12T06:00:00Z',
  owner: null,
  ownerId: null,
  existingFamily: false,
  duplicateOf: null,
  examCandidateId: null,
  documents: [],
  waitlist: null,
  piiPurgedAt: null,
  studentId: null,
  contractId: null,
  ...over,
})
const PURGED = () =>
  lead({
    childFullName: 'Tozalangan lid',
    phone: '',
    contactName: '',
    piiPurgedAt: '2026-12-10T05:00:00Z',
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
const body = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset())
  api.get.mockResolvedValue(lead())
  api.tasks.mockResolvedValue({ items: [] })
  api.activities.mockResolvedValue({ items: [], meta: { total: 0 } })
})
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
})

const MANAGE = ['leads.view', 'leads.manage', 'leads.convert']

describe('LeadProfileView: ma`lumotni tozalash', () => {
  it("xavfli zona faqat leads.manage da; ruxsatsiz ko'rinmaydi", async () => {
    const view = await mountView(['leads.view'])
    expect(view.find('[data-testid="danger-zone"]').exists()).toBe(false)
    view.unmount()
    const w = await mountView(MANAGE)
    expect(w.find('[data-testid="danger-zone"]').exists()).toBe(true)
    w.unmount()
  })

  it("modal: ism yozilmaguncha tugma o'chiq; tasdiq API ni chaqiradi va profil yangilanadi", async () => {
    api.purge.mockResolvedValueOnce(PURGED())
    const w = await mountView(MANAGE)
    await w.get('[data-testid="purge-open"]').trigger('click')
    await flushPromises()
    expect(body('purge-submit')!.hasAttribute('disabled')).toBe(true)
    const input = body('purge-name') as unknown as HTMLInputElement
    input.value = 'Nilufar Saidova'
    input.dispatchEvent(new Event('input'))
    await flushPromises()
    expect(body('purge-submit')!.hasAttribute('disabled')).toBe(false)
    api.get.mockResolvedValue(PURGED())
    body('purge-submit')!.click()
    await flushPromises()
    expect(api.purge).toHaveBeenCalledWith('l1', 'Nilufar Saidova')
    // profil yangilandi: banner, belgi, modal yopilgan
    expect(w.find('[data-testid="purged-banner"]').exists()).toBe(true)
    expect(w.get('[data-testid="lead-name"]').text()).toBe('Tozalangan lid')
    expect(body('purge-name')).toBeNull()
    w.unmount()
  })

  it("400: modal ochiq qoladi, xato ko'rsatiladi", async () => {
    api.purge.mockRejectedValueOnce(new ApiError('VALIDATION_ERROR', 'Bola ismi mos kelmadi', 400))
    const w = await mountView(MANAGE)
    await w.get('[data-testid="purge-open"]').trigger('click')
    await flushPromises()
    const input = body('purge-name') as unknown as HTMLInputElement
    input.value = 'Nilufar Saidova'
    input.dispatchEvent(new Event('input'))
    await flushPromises()
    body('purge-submit')!.click()
    await flushPromises()
    expect(body('purge-error')!.textContent).toContain('mos kelmadi')
    expect(w.find('[data-testid="purged-banner"]').exists()).toBe(false)
    w.unmount()
  })

  it("ochiq lid: 'avval rad etiladi' ogohlantirishi", async () => {
    api.get.mockResolvedValue(lead({ stage: 'contacted', lostReason: null }))
    const w = await mountView(MANAGE)
    await w.get('[data-testid="purge-open"]').trigger('click')
    await flushPromises()
    expect(body('purge-open-warning')).not.toBeNull()
    w.unmount()
  })

  it("tozalangan lid: banner bor; tahrirlash, xabar, qabul, rad etish, vazifa, izoh, xavfli zona yo'q", async () => {
    api.get.mockResolvedValue(PURGED())
    const w = await mountView(MANAGE)
    expect(w.get('[data-testid="purged-banner"]').text()).toContain("Ma'lumot tozalangan")
    expect(w.find('[data-testid="chip-purged"]').exists()).toBe(true)
    for (const id of [
      'edit',
      'message-open',
      'waitlist-open',
      'convert',
      'reject',
      'add-task',
      'activity-text',
      'save-note',
      'danger-zone',
      'assign-me',
      'lead-phone-full',
    ]) {
      expect(w.find(`[data-testid="${id}"]`).exists(), id).toBe(false)
    }
    // bosqich chizig'i faqat ko'rsatish: barcha bosqich tugmalari o'chiq
    const stageBtns = w.findAll('[data-testid="stage-bar"] button')
    expect(stageBtns.length).toBeGreaterThan(0)
    for (const b of stageBtns) expect(b.attributes('disabled')).toBeDefined()
    w.unmount()
  })

  it("oddiy lidda banner va belgi yo'q, tugmalar bor", async () => {
    api.get.mockResolvedValue(lead({ stage: 'contacted', lostReason: null }))
    const w = await mountView(MANAGE)
    expect(w.find('[data-testid="purged-banner"]').exists()).toBe(false)
    expect(w.find('[data-testid="edit"]').exists()).toBe(true)
    expect(w.find('[data-testid="add-task"]').exists()).toBe(true)
    w.unmount()
  })
})
