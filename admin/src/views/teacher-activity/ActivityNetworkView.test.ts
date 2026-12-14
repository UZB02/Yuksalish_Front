import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import type { User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'
import ActivityNetworkView from './ActivityNetworkView.vue'

const network = vi.fn()
vi.mock('@/api/teacherActivity.api', () => ({
  teacherActivityApi: { network: (...a: unknown[]) => network(...a) },
}))
const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const school = (id: string, name: string, gradedPct: number | null, over = {}) => ({
  schoolId: id,
  name,
  isActive: true,
  attendanceMode: 'lesson',
  teachers: 40,
  teachersWithData: 38,
  planned: 500,
  graded: 400,
  gradedPct,
  gradedByOthers: 0,
  attendedPct: 91,
  avgLateDays: 1.2,
  unplannedGrades: 3,
  noTimetableTeachers: 2,
  lowDataTeachers: 1,
  pendingFrom: '2026-12-07',
  lastComputedAt: '2026-12-10T01:31:00Z',
  ...over,
})

let wrapper: VueWrapper | null = null
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T06:00:00Z'))
  localStorage.clear()
  network.mockReset()
  network.mockResolvedValue({
    from: '2026-11-30',
    to: '2026-12-06',
    schools: [
      school('s1', 'Yuksalish 1-maktab', 81),
      school('s2', 'Yuksalish 2-filial', 60, { attendanceMode: 'daily' }),
    ],
    totals: {
      schools: 2,
      teachers: 80,
      planned: 1000,
      graded: 700,
      gradedPct: 70,
      unplannedGrades: 6,
      noTimetableTeachers: 4,
    },
    lastRun: null,
    generatedAt: '2026-12-10T06:00:00Z',
    tookMs: 300,
  })
})
afterEach(() => {
  vi.useRealTimers()
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

async function mountView() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('t', {
    id: 'u',
    role: 'superadmin',
    schoolId: null,
    permissions: [],
  } as unknown as User)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/n', name: 'teacher-activity-network', component: ActivityNetworkView },
      { path: '/a', name: 'teacher-activity', component: { template: '<div />' } },
    ],
  })
  await router.push('/n')
  await router.isReady()
  const push = vi.spyOn(router, 'push')
  wrapper = mount(ActivityNetworkView, {
    global: { plugins: [pinia, i18n, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return { w: wrapper, push }
}

describe('Faollik: Barcha maktablar', () => {
  it("o'tgan hafta bilan so'raydi; KPI va qatorlar", async () => {
    const { w } = await mountView()
    expect(network).toHaveBeenCalledWith({ from: '2026-11-30', to: '2026-12-06' })
    expect(w.find('[data-testid="kpi-schools"]').text()).toBe('2')
    expect(w.find('[data-testid="kpi-graded"]').text()).toBe('70%')
    expect(w.find('[data-testid="kpi-low"]').text()).toBe('1')
    const t = w.text()
    expect(t).toContain('Yuksalish 1-maktab')
    expect(t).toContain("Baho qo'yilgan")
    expect(t).not.toMatch(/Baholangan/)
  })

  it('kunlik davomat rejimli maktabda davomat "—"', async () => {
    const { w } = await mountView()
    expect(w.find('[data-testid="network-row-s2"]').text()).toContain('—')
    expect(w.find('[data-testid="network-row-s1"]').text()).toContain('91%')
  })

  it("qator bosilsa maktab tanlanadi va maktab sahifasiga o'tadi", async () => {
    const { w, push } = await mountView()
    await w.find('[data-testid="network-row-s1"]').trigger('click')
    expect(useSchoolContextStore().schoolId).toBe('s1')
    expect(push).toHaveBeenCalledWith({ name: 'teacher-activity' })
  })

  it('davr almashganda qayta so`raydi', async () => {
    const { w } = await mountView()
    network.mockClear()
    await w.find('[data-testid="period-month"]').trigger('click')
    await flushPromises()
    expect(network).toHaveBeenCalledWith({ from: '2026-12-01', to: '2026-12-10' })
  })
})
