import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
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
