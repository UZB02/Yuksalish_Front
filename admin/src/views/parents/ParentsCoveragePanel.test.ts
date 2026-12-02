import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { parentsApi } from '@/api/parents.api'
import type { ParentsCoverage, ParentsCoverageStudent } from '@/api/types'
import ParentsCoveragePanel from './ParentsCoveragePanel.vue'

vi.mock('@/api/parents.api', () => ({
  parentsApi: { stats: vi.fn(), statsStudents: vi.fn(), exportCoverage: vi.fn() },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/students/:id', name: 'student-profile', component: { template: '<i/>' } },
    { path: '/classes/:id', name: 'class-detail', component: { template: '<i/>' } },
  ],
})

const stats = (over: Partial<ParentsCoverage> = {}): ParentsCoverage => ({
  students: 100,
  withParent: 60,
  activated: 40,
  telegram: 20,
  noPhone: 7,
  pendingLinks: 3,
  unusedInvites: 11,
  withParentPct: 60,
  activatedPct: 40,
  telegramPct: 20,
  linksBySource: { admin: 5, import: 6, phone_match: 7, invite_code: 8 },
  classes: [
    {
      classId: 'c1',
      className: '7-A',
      grade: 7,
      students: 25,
      withParent: 20,
      activated: 10,
      telegram: 5,
      noPhone: 2,
      pendingLinks: 0,
      unusedInvites: 1,
      withParentPct: 80,
      activatedPct: 40,
      telegramPct: 20,
    },
  ],
  ...over,
})
const student = (over: Partial<ParentsCoverageStudent> = {}): ParentsCoverageStudent => ({
  id: 's1',
  fullName: 'Karimov Ali',
  classId: 'c1',
  className: '7-A',
  hasParentPhone: true,
  status: 'no_parent',
  activeParents: 0,
  telegramLinked: false,
  pendingLinks: 0,
  unusedInvites: 0,
  ...over,
})
const page = (items: ParentsCoverageStudent[], totalPages = 1) => ({
  items,
  meta: { page: 1, limit: 20, total: items.length, totalPages },
})

const mountIt = () =>
  mount(ParentsCoveragePanel, { global: { plugins: [i18n, router] }, attachTo: document.body })

beforeEach(() => {
  setActivePinia(createPinia())
  vi.mocked(parentsApi.stats).mockResolvedValue(stats())
  vi.mocked(parentsApi.statsStudents).mockResolvedValue(page([student()]))
  vi.mocked(parentsApi.exportCoverage).mockResolvedValue('qamrov.xlsx')
})
afterEach(() => {
  document.body.innerHTML = ''
  vi.clearAllMocks()
})

describe('ParentsCoveragePanel', () => {
  it('KPI kartalar, manbalar va sinflar jadvali', async () => {
    const w = mountIt()
    await flushPromises()
    expect(w.find('[data-testid="kpi-students"]').text()).toContain('100')
    expect(w.find('[data-testid="kpi-withParent"]').text()).toContain('60%')
    expect(w.find('[data-testid="kpi-unusedInvites"]').text()).toContain('11')
    expect(w.find('[data-testid="coverage-sources"]').text()).toContain('8')
    expect(w.find('[data-testid="coverage-class-row"]').text()).toBe('7-A')
    expect(w.findAll('[role="progressbar"]').length).toBeGreaterThan(0)
  })

  it("filtr tugmasi so'rov parametrini o'zgartiradi, sahifa 1 ga qaytadi", async () => {
    const w = mountIt()
    await flushPromises()
    expect(parentsApi.statsStudents).toHaveBeenLastCalledWith({
      page: 1,
      limit: 20,
      classId: undefined,
      filter: undefined,
    })
    await w.find('[data-testid="cov-filter-no_telegram"]').trigger('click')
    await flushPromises()
    expect(parentsApi.statsStudents).toHaveBeenLastCalledWith(
      expect.objectContaining({ filter: 'no_telegram', page: 1 }),
    )
  })

  it("sinf qatorini bosish shu sinf bo'yicha so'raydi", async () => {
    const w = mountIt()
    await flushPromises()
    await w.find('[data-testid="coverage-class-row"]').trigger('click')
    await flushPromises()
    expect(parentsApi.statsStudents).toHaveBeenLastCalledWith(
      expect.objectContaining({ classId: 'c1' }),
    )
  })

  it("sahifalash: keyingi sahifa so'raladi", async () => {
    vi.mocked(parentsApi.statsStudents).mockResolvedValue(page([student()], 3))
    const w = mountIt()
    await flushPromises()
    const next = w
      .findAll('button')
      .find((b) => /keyingi|next|›|>/i.test(b.attributes('aria-label') ?? b.text()))
    expect(next).toBeTruthy()
    await next!.trigger('click')
    await flushPromises()
    expect(parentsApi.statsStudents).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
  })

  it("o'quvchi qatori: holat badge va profil/sinf havolalari", async () => {
    const w = mountIt()
    await flushPromises()
    expect(w.find('[data-testid="cov-status"]').text()).toBe("Ota-onasi yo'q")
    expect(w.find('[data-testid="cov-profile"]').attributes('href')).toBe('/students/s1')
    expect(w.find('[data-testid="cov-class-invites"]').attributes('href')).toBe('/classes/c1')
  })

  it('Excel tugmasi eksportni chaqiradi', async () => {
    const w = mountIt()
    await flushPromises()
    await w.find('[data-testid="coverage-export"]').trigger('click')
    await flushPromises()
    expect(parentsApi.exportCoverage).toHaveBeenCalledTimes(1)
  })

  it("bo'sh holat: o'quvchi yo'q", async () => {
    vi.mocked(parentsApi.stats).mockResolvedValue(stats({ students: 0, classes: [] }))
    vi.mocked(parentsApi.statsStudents).mockResolvedValue(page([]))
    const w = mountIt()
    await flushPromises()
    expect(w.text()).toContain("Hali o'quvchilar yo'q")
  })

  it("xato: qayta urinish tugmasi stats ni qayta so'raydi", async () => {
    vi.mocked(parentsApi.stats).mockRejectedValueOnce(new Error('x'))
    const w = mountIt()
    await flushPromises()
    expect(w.text()).toContain("Qamrovni yuklab bo'lmadi")
    const retry = w.findAll('button').find((b) => b.text() === 'Qayta urinish')
    await retry!.trigger('click')
    await flushPromises()
    expect(parentsApi.stats).toHaveBeenCalledTimes(2)
    expect(w.find('[data-testid="kpi-students"]').exists()).toBe(true)
  })
})
