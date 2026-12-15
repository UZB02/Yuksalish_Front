import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import { __resetBodyLock } from '@/composables/useBodyLock'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'
import LeadReportView from './LeadReportView.vue'

const summary = vi.hoisted(() => vi.fn())
const exportXlsx = vi.hoisted(() => vi.fn())
const costs = vi.hoisted(() => vi.fn())
const yearsList = vi.hoisted(() => vi.fn())
vi.mock('@/api/leadReports.api', () => ({
  leadReportsApi: {
    summary: (...a: unknown[]) => summary(...a),
    exportXlsx: (...a: unknown[]) => exportXlsx(...a),
    costs: (...a: unknown[]) => costs(...a),
    saveCost: vi.fn(),
    removeCost: vi.fn(),
    saveTargets: vi.fn(),
  },
}))
vi.mock('@/api/academicYears.api', () => ({
  academicYearsApi: { list: (...a: unknown[]) => yearsList(...a) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const stage = (s: string, reached: number, prev: number | null, of: number) => ({
  stage: s,
  reached,
  fromPrevPercent: prev,
  ofTotalPercent: of,
})
const report = (over: Record<string, unknown> = {}) => ({
  period: { from: '2026-09-17', to: '2026-12-15' },
  filters: { academicYearId: null, ownerId: null, source: null },
  funnel: {
    total: 214,
    won: 60,
    lost: 20,
    open: 134,
    conversionPercent: 28,
    stages: [
      stage('new', 214, 100, 100),
      stage('contacted', 176, 82.2, 82.2),
      stage('visit', 118, 67, 55),
      stage('assessment', 88, 74.6, 41),
      stage('offer', 70, 79.5, 33),
      stage('won', 60, 85.7, 28),
    ],
  },
  lostReasons: [
    { reason: 'Narx', count: 12, sharePercent: 60 },
    { reason: null, count: 8, sharePercent: 40 },
  ],
  sources: {
    rows: [
      {
        source: 'instagram',
        leads: 72,
        won: 11,
        conversionPercent: 15.3,
        avgAdmissionDays: 23,
        cost: 9_000_000,
        costPerLead: 125_000,
        costPerStudent: 818_182,
      },
      {
        source: 'referral',
        leads: 38,
        won: 21,
        conversionPercent: 55.3,
        avgAdmissionDays: 11,
        cost: null,
        costPerLead: null,
        costPerStudent: null,
      },
    ],
    total: {
      leads: 110,
      won: 32,
      conversionPercent: 29.1,
      avgAdmissionDays: 15,
      cost: 9_000_000,
      costPerLead: 81_818,
      costPerStudent: 281_250,
    },
  },
  staff: [
    {
      ownerId: 'o1',
      fullName: 'Dilnoza N.',
      assigned: 96,
      avgFirstContactHours: 3,
      overdueTasks: 1,
      won: 31,
      conversionPercent: 32.3,
    },
    {
      ownerId: 'o2',
      fullName: 'Madina K.',
      assigned: 34,
      avgFirstContactHours: 26,
      overdueTasks: 2,
      won: 7,
      conversionPercent: 20.6,
    },
  ],
  plan: {
    academicYear: { id: 'y1', name: '2027-2028' },
    rows: Array.from({ length: 12 }, (_, g) => ({
      grade: g,
      target: g === 1 ? 60 : g === 4 ? 10 : 0,
      admitted: g === 1 ? 38 : g === 4 ? 10 : 0,
      contract: g === 1 ? 6 : 0,
      open: g === 1 ? 21 : 0,
      waitlist: g === 4 ? 3 : 0,
      fulfilmentPercent: g === 1 ? 63.3 : g === 4 ? 100 : null,
      seats:
        g === 1 ? { classes: 2, capacity: 60, students: 50, free: 10, unlimited: false } : null,
    })),
    total: {
      target: 70,
      admitted: 48,
      contract: 6,
      open: 21,
      waitlist: 3,
      fulfilmentPercent: 68.6,
    },
  },
  demand: [{ grade: 1, direction: 'Matematika', count: 5 }],
  ...over,
})
const emptyReport = () =>
  report({
    funnel: { total: 0, won: 0, lost: 0, open: 0, conversionPercent: null, stages: [] },
    lostReasons: [],
    sources: {
      rows: [],
      total: {
        leads: 0,
        won: 0,
        conversionPercent: null,
        avgAdmissionDays: null,
        cost: null,
        costPerLead: null,
        costPerStudent: null,
      },
    },
    staff: [],
    plan: {
      academicYear: { id: 'y1', name: '2027-2028' },
      rows: [],
      total: { target: 0, admitted: 0, contract: 0, open: 0, waitlist: 0, fulfilmentPercent: null },
    },
    demand: [],
  })

let w: VueWrapper | undefined
async function mountView(role: 'superadmin' | 'school_admin' = 'school_admin', school = true) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('tok', {
    id: 'u',
    fullName: 'U',
    username: 'u',
    role,
    schoolId: 's',
    permissions: ['leads.view', 'leads.reports'],
    isActive: true,
    lastLoginAt: null,
    createdAt: '',
  })
  if (role === 'superadmin' && school) useSchoolContextStore().select('s1')
  const stub = { template: '<div data-testid="stub" />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/leads/report', name: 'lead-report', component: LeadReportView },
      { path: '/leads/network', name: 'lead-report-network', component: stub },
    ],
  })
  await router.push('/leads/report')
  w = mount(
    { template: '<RouterView />' },
    { global: { plugins: [pinia, i18n, router] }, attachTo: document.body },
  )
  await flushPromises()
  return { w, router }
}
const select = (id: string) =>
  w!.findAllComponents(BaseSelect).find((c) => c.vm.$attrs['data-testid'] === id)!
const lastParams = () => summary.mock.calls.at(-1)![0] as Record<string, unknown>

beforeEach(() => {
  localStorage.clear()
  summary.mockReset()
  summary.mockResolvedValue(report())
  exportXlsx.mockReset()
  exportXlsx.mockResolvedValue('qabul.xlsx')
  costs.mockReset()
  costs.mockResolvedValue([])
  yearsList.mockReset()
  yearsList.mockResolvedValue({
    items: [
      {
        id: 'y1',
        name: '2026-2027',
        startDate: '2026-09-01',
        endDate: '2027-05-31',
        isActive: true,
      },
      {
        id: 'y2',
        name: '2027-2028',
        startDate: '2027-09-01',
        endDate: '2028-05-31',
        isActive: false,
      },
    ],
  })
})
afterEach(() => {
  w?.unmount()
  w = undefined
  document.body.innerHTML = ''
  __resetBodyLock()
})

describe('LeadReportView', () => {
  it('standart: oxirgi 90 kun, bir marta so`raladi; kartalar va ta`riflar ko`rinadi', async () => {
    await mountView()
    expect(summary).toHaveBeenCalledTimes(1)
    const p = lastParams()
    expect(p.from).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(p.to).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(p.academicYearId).toBeUndefined()
    for (const id of ['plan-card', 'funnel-card', 'sources-card', 'staff-card', 'demand-card']) {
      expect(w!.find(`[data-testid="${id}"]`).exists()).toBe(true)
    }
    expect(w!.find('[data-testid="definitions"]').text()).toContain('kalendar soat')
    expect(w!.find('[data-testid="plan-hint"]').text()).toContain("o'quv yili")
    expect(w!.find('[data-testid="funnel-hint"]').exists()).toBe(true)
    expect(w!.find('[data-testid="sources-hint"]').exists()).toBe(true)
    expect(w!.find('[data-testid="staff-hint"]').text()).toContain('kalendar soat')
  })

  it('reja jadvali: faqat ma`lumotli sinflar, bajarilish, bo`sh joy, navbat, jami', async () => {
    await mountView()
    expect(w!.findAll('[data-testid^="plan-row-"]')).toHaveLength(2)
    const r1 = w!.find('[data-testid="plan-row-1"]').text()
    expect(r1).toContain('1-sinf')
    expect(r1).toContain('63,3%')
    expect(r1).toContain('10')
    expect(w!.find('[data-testid="plan-row-4"]').text()).toContain('100%')
    expect(w!.find('[data-testid="plan-total"]').text()).toContain('68,6%')
    expect(w!.find('[role="progressbar"]').attributes('aria-valuenow')).toBe('63.3')
  })

  it('voronka, rad sabablari, manbalar (xarajat yo`q = tire), xodimlar (24 soatdan oshgan belgisi)', async () => {
    await mountView()
    expect(w!.find('[data-testid="funnel-contacted"]').text()).toContain('176 · 82,2%')
    expect(w!.find('[data-testid="funnel-new"]').text()).not.toContain('%')
    expect(w!.findAll('[data-testid="lost-row"]')[1]!.text()).toContain('Sababsiz')
    const ig = w!
      .find('[data-testid="source-row-instagram"]')
      .text()
      .replace(/\u00a0/g, ' ')
    expect(ig).toContain('9 000 000')
    expect(ig).toContain('23 kun')
    const ref = w!.find('[data-testid="source-row-referral"]').text()
    expect(ref).toContain('Tavsiya')
    expect(ref).toContain('55,3%')
    expect(ref).toContain('—')
    const rows = w!.findAll('[data-testid="staff-row"]')
    expect(rows[0]!.text()).not.toContain('⚠')
    expect(rows[1]!.text()).toContain('⚠')
    expect(rows[1]!.text()).toContain('26 soat')
  })

  it('bo`sh holatlar: har kartada izoh matni', async () => {
    summary.mockResolvedValue(emptyReport())
    await mountView()
    for (const id of [
      'plan-empty',
      'funnel-empty',
      'lost-empty',
      'sources-empty',
      'staff-empty',
      'demand-empty',
    ]) {
      expect(w!.find(`[data-testid="${id}"]`).exists(), id).toBe(true)
    }
  })

  it('filtrlar so`rovga o`tadi: manba, mas`ul (hisobotdagi xodimlardan), davr 30 kun, yil', async () => {
    await mountView()
    summary.mockClear()
    await select('source-select').vm.$emit('update:modelValue', 'instagram')
    await flushPromises()
    expect(lastParams().source).toBe('instagram')

    const owner = select('owner-select')
    expect(owner.props('options').map((o: { value: string }) => o.value)).toEqual(['', 'o1', 'o2'])
    await owner.vm.$emit('update:modelValue', 'o2')
    await flushPromises()
    expect(lastParams().ownerId).toBe('o2')

    await select('year-select').vm.$emit('update:modelValue', 'y2')
    await flushPromises()
    expect(lastParams().academicYearId).toBe('y2')

    const sel = w!.find('[data-testid="period-select"]')
    await sel.setValue('30')
    await flushPromises()
    const p = lastParams()
    const days = (Date.parse(`${p.to}T00:00:00Z`) - Date.parse(`${p.from}T00:00:00Z`)) / 86_400_000
    expect(days).toBe(29)
  })

  it('o`quv yili davri tanlangan (yoki faol) yil sanalari bilan so`raladi', async () => {
    await mountView()
    await w!.find('[data-testid="period-select"]').setValue('year')
    await flushPromises()
    expect(lastParams()).toMatchObject({ from: '2026-09-01', to: '2027-05-31' })
  })

  it('ixtiyoriy davr noto`g`ri bo`lsa so`rov ketmaydi va xato ko`rinadi', async () => {
    await mountView()
    summary.mockClear()
    await w!.find('[data-testid="period-select"]').setValue('custom')
    await w!.find('[data-testid="period-from"]').setValue('2026-12-10')
    await w!.find('[data-testid="period-to"]').setValue('2026-12-01')
    await flushPromises()
    expect(summary).not.toHaveBeenCalled()
    expect(w!.find('[data-testid="period-error"]').text()).toContain('Boshlanish')
    expect(w!.find('[data-testid="no-period"]').exists()).toBe(true)
    await w!.find('[data-testid="period-to"]').setValue('2026-12-20')
    await flushPromises()
    expect(lastParams()).toMatchObject({ from: '2026-12-10', to: '2026-12-20' })
  })

  it('xato: xabar va qayta urinish', async () => {
    summary.mockRejectedValueOnce(new Error('boom'))
    await mountView()
    expect(w!.find('[data-testid="error"]').exists()).toBe(true)
    await w!.find('[data-testid="error"] button').trigger('click')
    await flushPromises()
    expect(w!.find('[data-testid="content"]').exists()).toBe(true)
  })

  it('Excel: joriy filtrlar bilan yuklab olinadi', async () => {
    await mountView()
    await select('source-select').vm.$emit('update:modelValue', 'call')
    await flushPromises()
    await w!.find('[data-testid="export"]').trigger('click')
    await flushPromises()
    expect(exportXlsx).toHaveBeenCalledTimes(1)
    expect(exportXlsx.mock.calls[0]![0]).toMatchObject({ source: 'call' })
  })

  it('"Rejani tahrirlash": faqat superadmin', async () => {
    await mountView('school_admin')
    expect(w!.find('[data-testid="plan-edit"]').exists()).toBe(false)
    w!.unmount()
    await mountView('superadmin')
    expect(w!.find('[data-testid="plan-edit"]').exists()).toBe(true)
  })

  it('"Xarajat kiritish" oynasini ochadi', async () => {
    await mountView()
    await w!.find('[data-testid="cost-open"]').trigger('click')
    await flushPromises()
    expect(costs).toHaveBeenCalledTimes(1)
    expect(document.body.textContent).toContain('Reklama xarajati')
  })

  it('superadmin maktab tanlamagan: "Barcha maktablar" sahifasiga o`tadi, hisobot so`ralmaydi', async () => {
    const { router } = await mountView('superadmin', false)
    expect(router.currentRoute.value.name).toBe('lead-report-network')
    expect(summary).not.toHaveBeenCalled()
  })
})
