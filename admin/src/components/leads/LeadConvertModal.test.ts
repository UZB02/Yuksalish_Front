import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import type { ConvertPreview, ConvertState } from '@/api/leads.api'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { useAuthStore } from '@/stores/auth'
import LeadConvertModal from './LeadConvertModal.vue'

const api = {
  convertPreview: vi.fn(),
  convertStudent: vi.fn(),
  convertParent: vi.fn(),
  convertContract: vi.fn(),
  convertFinish: vi.fn(),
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
const feePlans = vi.fn()
vi.mock('@/api/finance.api', () => ({
  financeApi: { feePlans: (...a: unknown[]) => feePlans(...a) },
}))

const empty: ConvertState = {
  student: null,
  parent: null,
  contract: null,
  finished: false,
  convertedAt: null,
}
const student = { id: 's1', fullName: 'Ali Valiyev', classId: 'c1', className: '4-B' }
const lead = {
  id: 'l1',
  childFullName: 'Ali Valiyev',
  relation: 'mother' as const,
  contactName: 'Gulnora',
}

const preview = (over: Partial<ConvertPreview> = {}): ConvertPreview => ({
  lead: {
    id: 'l1',
    childFullName: 'Ali Valiyev',
    birthDate: '2018-04-12',
    gender: 'male',
    stage: 'visit',
    targetGrade: 4,
    targetAcademicYearId: 'y1',
    assessment: null,
  },
  state: empty,
  duplicates: [],
  classes: [
    { id: 'c1', name: '4-A', grade: 4, academicYearId: 'y1', capacity: 28, count: 24, full: false },
    { id: 'c2', name: '4-B', grade: 4, academicYearId: 'y1', capacity: 28, count: 28, full: true },
  ],
  missingDocuments: [{ key: 'report', title: 'Oldingi maktab tabeli' }],
  parent: { exists: false, id: null, fullName: null },
  financeEnabled: true,
  ...over,
})

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

async function mountModal(permissions: string[] = ['leads.convert', 'finance.manage']) {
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
      { path: '/', component: stub },
      { path: '/students/:id', name: 'student-profile', component: stub },
      { path: '/finance/contracts/:id', name: 'finance-contract', component: stub },
    ],
  })
  await router.push('/')
  const w = mount(LeadConvertModal, {
    props: { open: true, lead },
    global: { plugins: [pinia, i18n, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return w
}

const q = (sel: string) => document.body.querySelector<HTMLElement>(sel)
const click = async (sel: string) => {
  q(sel)!.click()
  await flushPromises()
}

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset())
  feePlans.mockReset()
  feePlans.mockResolvedValue({
    items: [{ id: 'fp1', name: 'Boshlang`ich', monthlyAmount: 3200000 }],
  })
})
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
})

describe('LeadConvertModal', () => {
  it("1-qadam: ogohlantirishlar (yetishmayotgan hujjat, topilmadi) va to'la sinf", async () => {
    api.convertPreview.mockResolvedValue(preview())
    const w = await mountModal()
    expect(q('[data-testid="step-student"]')).not.toBeNull()
    expect(q('[data-testid="missing-docs"]')!.textContent).toContain('Oldingi maktab tabeli')
    expect(q('[data-testid="duplicates"]')).toBeNull()
    // Dastlabki tanlov: birinchi to'lmagan sinf; "Baribir qo'shish" yo'q
    expect(q('[data-testid="class-full"]')).toBeNull()
    expect(q('[data-testid="submit-student"]')!.textContent).toContain("O'quvchini yaratish")
    w.unmount()
  })

  it("takror o'quvchi: 'Mavjudga bog'lash' linkExistingStudentId yuboradi; boshqa lidga bog'langani bog'lanmaydi", async () => {
    api.convertPreview.mockResolvedValue(
      preview({
        duplicates: [
          {
            id: 's9',
            fullName: 'Ali Valiyev',
            birthDate: '2018-04-12',
            classId: 'c1',
            className: '4-A',
            status: 'active',
            linkedToOtherLead: false,
          },
          {
            id: 's8',
            fullName: 'Ali Valiyev',
            birthDate: '2018-04-12',
            classId: 'c1',
            className: '4-A',
            status: 'active',
            linkedToOtherLead: true,
          },
        ],
      }),
    )
    const w = await mountModal()
    expect(document.body.querySelectorAll('[data-testid="link-existing"]')).toHaveLength(1)
    api.convertStudent.mockResolvedValue({ created: false, state: { ...empty, student }, lead: {} })
    await click('[data-testid="link-existing"]')
    expect(api.convertStudent).toHaveBeenCalledWith('l1', { linkExistingStudentId: 's9' })
    expect(q('[data-testid="step-parent"]')).not.toBeNull()
    expect(w.emitted('changed')).toBeTruthy()
    w.unmount()
  })

  it("sinf to'la (409 classFull): ogohlantirish + 'Baribir qo'shish' allowOverCapacity bilan", async () => {
    api.convertPreview.mockResolvedValue(preview())
    const w = await mountModal()
    api.convertStudent.mockRejectedValueOnce(
      new ApiError('CONFLICT', "Sinf to'lgan", 409, [], {
        code: 'classFull',
        capacity: 28,
        count: 28,
      }),
    )
    await click('[data-testid="submit-student"]')
    expect(q('[data-testid="class-full"]')!.textContent).toContain('28/28')
    expect(q('[data-testid="submit-student"]')!.textContent).toContain("Baribir qo'shish")
    api.convertStudent.mockResolvedValueOnce({
      created: true,
      state: { ...empty, student },
      lead: {},
    })
    await click('[data-testid="submit-student"]')
    expect(api.convertStudent.mock.calls[0]![1]).toMatchObject({
      classId: 'c1',
      allowOverCapacity: false,
    })
    expect(api.convertStudent.mock.calls[1]![1]).toMatchObject({
      classId: 'c1',
      allowOverCapacity: true,
    })
    expect(q('[data-testid="step-parent"]')).not.toBeNull()
    w.unmount()
  })

  it("boshqa 409: 'band' xabari, usta holatni qayta yuklaydi", async () => {
    api.convertPreview.mockResolvedValue(preview())
    const w = await mountModal()
    api.convertStudent.mockRejectedValue(new ApiError('CONFLICT', 'band', 409, [], undefined))
    api.convertPreview.mockResolvedValue(preview({ state: { ...empty, student } }))
    await click('[data-testid="submit-student"]')
    expect(api.convertPreview).toHaveBeenCalledTimes(2)
    // Boshqa xodim o'quvchini yaratgan: 2-qadamga o'tadi
    expect(q('[data-testid="step-parent"]')).not.toBeNull()
    w.unmount()
  })

  it("qayta ochilganda o'quvchi qadami o'tkazib yuboriladi (state bo'yicha)", async () => {
    api.convertPreview.mockResolvedValue(preview({ state: { ...empty, student } }))
    const w = await mountModal()
    expect(q('[data-testid="step-student"]')).toBeNull()
    expect(q('[data-testid="step-parent"]')).not.toBeNull()
    expect(q('[data-testid="wz-student"]')!.dataset.state).toBe('done')
    w.unmount()
  })

  it("ruxsatsiz: shartnoma qadami yashirin, ota-onadan keyin 'Qabulni yakunlash'", async () => {
    api.convertPreview.mockResolvedValue(
      preview({ state: { ...empty, student, parent: { parentId: 'p', linkId: 'k' } } }),
    )
    const w = await mountModal(['leads.convert'])
    expect(q('[data-testid="wz-contract"]')).toBeNull()
    expect(q('[data-testid="step-contract"]')).toBeNull()
    expect(q('[data-testid="finish"]')).not.toBeNull()
    api.convertFinish.mockResolvedValue({
      created: true,
      state: { ...empty, student, parent: { parentId: 'p', linkId: 'k' }, finished: true },
      lead: {},
    })
    await click('[data-testid="finish"]')
    expect(w.emitted('finished')).toBeTruthy()
    expect(q('[data-testid="step-done"]')).not.toBeNull()
    expect(q('[data-testid="link-student"]')).not.toBeNull()
    w.unmount()
  })

  it("ruxsat bor: shartnoma qadami, qoralama yaratib yakunlaydi; 'Shartnomasiz yakunlash' ham bor", async () => {
    const parentDone = { ...empty, student, parent: { parentId: 'p', linkId: 'k' } }
    api.convertPreview.mockResolvedValue(preview({ state: parentDone }))
    const w = await mountModal()
    expect(q('[data-testid="step-contract"]')).not.toBeNull()
    expect(q('[data-testid="finish-no-contract"]')).not.toBeNull()
    expect(feePlans).toHaveBeenCalledWith({ academicYearId: 'y1', isActive: true })
    // Summasiz va tarifsiz yuborib bo'lmaydi
    await click('[data-testid="submit-contract"]')
    expect(api.convertContract).not.toHaveBeenCalled()
    const amount = q('[data-testid="amount"]') as HTMLInputElement
    amount.value = '3 200 000'
    amount.dispatchEvent(new Event('input'))
    api.convertContract.mockResolvedValue({
      created: true,
      state: { ...parentDone, contract: { id: 'ct1' } },
      lead: {},
    })
    api.convertFinish.mockResolvedValue({
      created: true,
      state: { ...parentDone, contract: { id: 'ct1' }, finished: true },
      lead: {},
    })
    await click('[data-testid="submit-contract"]')
    expect(api.convertContract.mock.calls[0]![1]).toMatchObject({
      monthlyAmount: 3200000,
      payerLinkId: 'k',
    })
    expect(api.convertFinish).toHaveBeenCalledTimes(1)
    expect(q('[data-testid="link-contract"]')).not.toBeNull()
    w.unmount()
  })

  it("'Shartnomasiz yakunlash' shartnoma yaratmaydi", async () => {
    const parentDone = { ...empty, student, parent: { parentId: 'p', linkId: 'k' } }
    api.convertPreview.mockResolvedValue(preview({ state: parentDone }))
    const w = await mountModal()
    api.convertFinish.mockResolvedValue({
      created: true,
      state: { ...parentDone, finished: true },
      lead: {},
    })
    await click('[data-testid="finish-no-contract"]')
    expect(api.convertContract).not.toHaveBeenCalled()
    expect(api.convertFinish).toHaveBeenCalledTimes(1)
    w.unmount()
  })
})
