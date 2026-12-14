import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import type { User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import ActivityWeeksView from './ActivityWeeksView.vue'

const weeks = vi.fn()
const teacher = vi.fn()
const warnings = vi.fn()
vi.mock('@/api/teacherActivity.api', () => ({
  teacherActivityApi: {
    weeks: (...a: unknown[]) => weeks(...a),
    teacher: (...a: unknown[]) => teacher(...a),
    warnings: (...a: unknown[]) => warnings(...a),
  },
}))
vi.mock('@/api/subjects.api', () => ({
  subjectsApi: {
    list: () => Promise.resolve({ items: [{ id: 'sub1', name: 'Matematika', isActive: true }] }),
  },
}))
vi.mock('@/api/settings.api', () => ({
  settingsApi: { get: () => Promise.resolve({ effective: {}, global: {}, override: null }) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const starts = ['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14']
const cells = (pcts: (number | null)[]) =>
  pcts.map((p, i) => ({
    weekStart: starts[i]!,
    planned: p === null ? 0 : 10,
    graded: p === null ? 0 : Math.round(p / 10),
    gradedPct: p,
    excludedDays: 0,
  }))
const tch = (id: string, name: string, pcts: (number | null)[], total: number | null) => ({
  id,
  fullName: name,
  isActive: true,
  subjects: ['Fizika'],
  total: {
    planned: total === null ? 0 : 10,
    graded: total === null ? 0 : Math.round(total / 10),
    gradedPct: total,
  },
  weeks: cells(pcts),
})
const report = () => ({
  weeks: starts.map((weekStart, i) => ({
    weekStart,
    weekEnd: weekStart.replace(/\d\d$/, (d) => String(Number(d) + 6).padStart(2, '0')),
    hasPending: i === 4,
  })),
  teachers: [
    tch('t1', 'Aliyev Sardor', [0, 0, 0, 0, 0], 0),
    tch('t2', 'Karimova Dilnoza', [40, 45, 50, 55, 60], 50),
    tch('t3', 'Qodirova Madina', [90, 95, 90, 95, 100], 94),
    tch('t4', 'Tursunov Bobur', [null, null, 80, 80, null], 80),
  ],
  threshold: 70,
})
const detail = () => ({
  teacher: { id: 't2', fullName: 'Karimova Dilnoza', isActive: true },
  from: '2026-12-14',
  to: '2026-12-20',
  mode: 'lesson',
  pendingFrom: '2026-12-14',
  summary: {
    planned: 10,
    graded: 5,
    gradedPct: 50,
    noTimetable: false,
    lowData: false,
    attended: null,
    attendedPct: null,
  },
  lastActivityAt: null,
  lastWriteDate: null,
  weeks: [],
  classSubjects: [],
  lateness: { buckets: { d0: 0, d1: 0, d2_3: 0, d4p: 0 }, avgLateDays: null },
  days: [],
  lastRun: null,
})

let wrapper: VueWrapper | null = null
async function mountView() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('t', {
    id: 'u1',
    role: 'school_admin',
    schoolId: 's1',
    permissions: ['teachers.activity'],
  } as unknown as User)
  const empty = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/a', name: 'teacher-activity', component: empty },
      { path: '/wk', name: 'teacher-activity-weeks', component: ActivityWeeksView },
      { path: '/w', name: 'teacher-activity-warnings', component: empty },
      { path: '/c', name: 'teacher-activity-calendar', component: empty },
      { path: '/n', name: 'teacher-activity-network', component: empty },
    ],
  })
  await router.push('/wk')
  await router.isReady()
  wrapper = mount(ActivityWeeksView, {
    global: { plugins: [pinia, i18n, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-16T06:00:00Z'))
  for (const m of [weeks, teacher, warnings]) m.mockReset()
  weeks.mockResolvedValue(report())
  teacher.mockResolvedValue(detail())
  warnings.mockResolvedValue({ warnings: [] })
})
afterEach(() => {
  vi.useRealTimers()
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('Haftalar: issiqlik xaritasi', () => {
  it('standart 8 hafta, nofaol yashirin; tab va yorliq', async () => {
    const w = await mountView()
    expect(weeks).toHaveBeenCalledWith(
      expect.objectContaining({ weeks: 8, includeInactive: false }),
    )
    expect(
      w.find('[data-testid="activity-tab-teacher-activity-weeks"]').attributes('aria-current'),
    ).toBe('page')
    expect(w.find('[data-testid="heat-legend"]').exists()).toBe(true)
  })

  it('qatorlar 4 guruhga bo`linadi; dars yo`qlar oxirida; guruh sarlavhasida soni', async () => {
    const w = await mountView()
    const titles = w.findAll('[data-testid="heat-group-title"]').map((x) => x.text())
    expect(titles).toHaveLength(3)
    expect(titles[0]).toContain('Foydalanmayapti')
    expect(titles[0]).toContain('1')
    expect(titles[1]).toContain("O'rtacha")
    expect(titles[2]).toContain('Yaxshi')
    expect(titles[2]).toContain('2')
    expect(w.find('[data-testid="heat-group-unused"]').text()).toContain('Aliyev Sardor')
    expect(w.find('[data-testid="heat-group-mid"]').text()).toContain('Karimova Dilnoza')
    expect(w.find('[data-testid="heat-group-good"]').text()).toContain('Qodirova Madina')
    // t4: yig'indi 80% -> yaxshi (nil kataklar guruhga ta'sir qilmaydi)
    expect(w.find('[data-testid="heat-group-good"]').text()).toContain('Tursunov Bobur')
  })

  it('planned=0 katak chiziqli "dars yo`q", foizli katakda foiz; trend belgisi', async () => {
    const w = await mountView()
    expect(w.find('[data-testid="heat-nil-t4-0"]').text()).toBe('—')
    expect(w.find('[data-testid="heat-nil-t4-0"]').attributes('aria-label')).toContain("dars yo'q")
    expect(w.find('[data-testid="heat-cell-t2-2"]').text()).toBe('50%')
    // t2: 60 - 40 = +20 (▲)
    expect(w.find('[data-testid="heat-row-t2"] [data-testid="heat-trend"]').text()).toBe('▲ 20')
    // t4: oxirgi hafta dars yo'q -> trend yo'q
    expect(w.find('[data-testid="heat-row-t4"] [data-testid="heat-trend"]').text()).toBe('—')
    // oxirgi hafta tugamagan: izoh
    expect(w.find('[data-testid="heat-pending-note"]').exists()).toBe(true)
  })

  it('hafta soni va fan filtri qayta so`raydi; nofaol belgisi true yuboradi', async () => {
    const w = await mountView()
    weeks.mockClear()
    await w.find('[data-testid="weeks-12"]').trigger('click')
    await flushPromises()
    expect(weeks).toHaveBeenCalledWith(expect.objectContaining({ weeks: 12 }))
    await w.find('select[data-testid="filter-subject"]').setValue('sub1')
    await flushPromises()
    expect(weeks).toHaveBeenCalledWith(expect.objectContaining({ subjectId: 'sub1' }))
    await w.find('[data-testid="show-inactive"] input').setValue(true)
    await flushPromises()
    expect(weeks).toHaveBeenCalledWith(expect.objectContaining({ includeInactive: true }))
  })

  it('katak bosilsa shu hafta davri bilan drawer ochiladi', async () => {
    const w = await mountView()
    await w.find('[data-testid="heat-cell-t2-2"]').trigger('click')
    await flushPromises()
    expect(teacher).toHaveBeenCalledWith('t2', { from: '2026-11-30', to: '2026-12-06' })
    expect(document.querySelector('[data-testid="detail-drawer"]')).not.toBeNull()
  })

  it('saralash: ism bo`yicha tartib', async () => {
    const w = await mountView()
    await w.find('select[data-testid="heat-sort"]').setValue('name')
    const ids = w
      .findAll('[data-testid="heat-group-good"] [data-testid^="heat-row-"]')
      .map((r) => r.attributes('data-testid'))
    expect(ids).toEqual(['heat-row-t3', 'heat-row-t4'])
  })

  it('bo`sh natija', async () => {
    weeks.mockResolvedValue({ ...report(), teachers: [] })
    const w = await mountView()
    expect(w.find('[data-testid="weeks-empty"]').exists()).toBe(true)
  })
})
