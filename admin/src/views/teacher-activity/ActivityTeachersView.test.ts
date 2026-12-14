import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'
import ActivityTeachersView from './ActivityTeachersView.vue'

const teachers = vi.fn()
const teacher = vi.fn()
const warnings = vi.fn()
const exportXlsx = vi.fn()
vi.mock('@/api/teacherActivity.api', () => ({
  teacherActivityApi: {
    teachers: (...a: unknown[]) => teachers(...a),
    teacher: (...a: unknown[]) => teacher(...a),
    warnings: (...a: unknown[]) => warnings(...a),
    exportXlsx: (...a: unknown[]) => exportXlsx(...a),
  },
}))
vi.mock('@/api/subjects.api', () => ({
  subjectsApi: {
    list: () => Promise.resolve({ items: [{ id: 'sub1', name: 'Matematika', isActive: true }] }),
  },
}))
vi.mock('@/api/classes.api', () => ({
  classesApi: {
    list: () => Promise.resolve({ items: [{ id: 'c1', name: '7-A', isArchived: false }] }),
  },
}))
vi.mock('@/api/settings.api', () => ({
  settingsApi: {
    get: () =>
      Promise.resolve({
        effective: { enabled: false, minGradedPct: 75 },
        global: {},
        override: null,
      }),
  },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const lb = { d0: 4, d1: 2, d2_3: 1, d4p: 0 }
const base = {
  gradedByOthers: 0,
  attended: null,
  attendedPct: null,
  attendedByOthers: 0,
  gradesCount: 12,
  lateBuckets: lb,
  avgLateDays: 0.6,
  unplannedGrades: 0,
  activeDays: 4,
  noTimetable: false,
  lowData: false,
  pendingDays: 0,
  isActive: true,
  lastActivityAt: '2026-12-09T05:00:00Z',
  lastWriteDate: '2026-12-09',
}
const row = (id: string, name: string, planned: number, graded: number, over = {}) => ({
  ...base,
  teacherId: id,
  fullName: name,
  planned,
  graded,
  gradedPct: planned ? Math.round((graded / planned) * 1000) / 10 : null,
  ...over,
})
const report = () => ({
  from: '2026-11-30',
  to: '2026-12-06',
  mode: 'lesson',
  pendingFrom: '2026-12-07',
  filtered: false,
  minWeeklyLessons: 4,
  teachers: [
    row('t1', 'Karimova Dilnoza', 18, 18),
    row('t2', 'Aliyev Sardor', 20, 10),
    row('t3', 'Qodirova Madina', 2, 2, { lowData: true }),
    row('t4', 'Tursunov Bobur', 0, 0, { noTimetable: true, gradedPct: null }),
  ],
  lastRun: {
    kind: 'nightly',
    from: '',
    to: '',
    startedAt: '',
    finishedAt: '2026-12-10T01:31:00Z',
    schools: 1,
    errors: 0,
  },
})
const detail = () => ({
  teacher: { id: 't2', fullName: 'Aliyev Sardor', isActive: true },
  from: '2026-11-30',
  to: '2026-12-06',
  mode: 'lesson',
  pendingFrom: '2026-12-07',
  summary: { ...base, planned: 20, graded: 10, gradedPct: 50, lateBuckets: lb },
  lastActivityAt: '2026-12-09T05:00:00Z',
  lastWriteDate: '2026-12-09',
  weeks: [
    {
      weekStart: '2026-11-16',
      planned: 18,
      graded: 16,
      gradedPct: 88.9,
      attended: null,
      attendedPct: null,
      gradesCount: 1,
      avgLateDays: 1,
      activeDays: 4,
      hasPending: false,
    },
    {
      weekStart: '2026-11-23',
      planned: 18,
      graded: 9,
      gradedPct: 50,
      attended: null,
      attendedPct: null,
      gradesCount: 1,
      avgLateDays: 1,
      activeDays: 3,
      hasPending: false,
    },
  ],
  classSubjects: [
    {
      classId: 'c1',
      subjectId: 'sub1',
      className: '7-A',
      subjectName: 'Matematika',
      planned: 10,
      graded: 4,
      attended: null,
      gradedPct: 40,
      attendedPct: null,
    },
  ],
  lateness: { buckets: lb, avgLateDays: 0.6 },
  days: [],
  lastRun: null,
})

let wrapper: VueWrapper | null = null
async function mountView(role: Role = 'school_admin') {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('t', {
    id: 'u1',
    role,
    schoolId: role === 'superadmin' ? null : 's1',
    permissions: ['teachers.activity'],
  } as unknown as User)
  if (role === 'superadmin') useSchoolContextStore().select('s1')
  const empty = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/a', name: 'teacher-activity', component: ActivityTeachersView },
      { path: '/w', name: 'teacher-activity-warnings', component: empty },
      { path: '/c', name: 'teacher-activity-calendar', component: empty },
      { path: '/n', name: 'teacher-activity-network', component: empty },
    ],
  })
  await router.push('/a')
  await router.isReady()
  const push = vi.spyOn(router, 'push')
  wrapper = mount(ActivityTeachersView, {
    global: { plugins: [pinia, i18n, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return { w: wrapper, push }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T06:00:00Z'))
  localStorage.clear()
  for (const m of [teachers, teacher, warnings, exportXlsx]) m.mockReset()
  teachers.mockResolvedValue(report())
  teacher.mockResolvedValue(detail())
  warnings.mockResolvedValue({ warnings: [] })
})
afterEach(() => {
  vi.useRealTimers()
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe("Maktab: o'qituvchilar faolligi", () => {
  it("standart davr o'tgan hafta; 4 KPI va 'Baho qo'yilgan darslar' nomi", async () => {
    const { w } = await mountView()
    expect(teachers).toHaveBeenCalledWith(
      expect.objectContaining({ from: '2026-11-30', to: '2026-12-06' }),
    )
    const t = w.text()
    expect(t).toContain("Baho qo'yilgan darslar")
    expect(t).toContain("Jadvaldagi darslarning nechtasida kamida 1 ta baho qo'yilgan")
    expect(t).not.toMatch(/Baholangan/)
    expect(w.find('[data-testid="kpi-graded"]').text()).toBe('75%')
    expect(w.find('[data-testid="kpi-low"]').text()).toBe('1')
    expect(w.find('[data-testid="kpi-nott"]').text()).toBe('1')
  })

  it('holat chiplari sozlamadagi chegara (75%) bilan hisoblanadi va filtrlaydi', async () => {
    const { w } = await mountView()
    expect(w.find('[data-testid="chip-all"]').text()).toContain('4')
    expect(w.find('[data-testid="chip-bad"]').text()).toContain('1')
    await w.find('[data-testid="chip-bad"]').trigger('click')
    const rows = w.findAll('[data-testid^="activity-row-"]')
    expect(rows).toHaveLength(1)
    expect(rows[0]!.text()).toContain('Aliyev Sardor')
  })

  it('jadvalsiz va kam ma`lumotda foiz o`rniga "—"', async () => {
    const { w } = await mountView()
    const nott = w.find('[data-testid="activity-row-t4"]').text()
    expect(nott).toContain('Jadvalsiz')
    expect(nott).toContain('—')
    expect(w.find('[data-testid="activity-row-t3"]').text()).toContain("Kam ma'lumot")
  })

  it('saralash: ustun sarlavhasini bosish tartibni o`zgartiradi', async () => {
    const { w } = await mountView()
    let names = w.findAll('[data-testid^="activity-row-"]').map((r) => r.text())
    expect(names[0]).toContain('Aliyev') // 'graded' o'sish: 50% birinchi
    await w.find('[data-testid="sort-name"]').trigger('click')
    names = w.findAll('[data-testid^="activity-row-"]').map((r) => r.text())
    expect(names[0]).toContain('Aliyev')
    await w.find('[data-testid="sort-name"]').trigger('click')
    names = w.findAll('[data-testid^="activity-row-"]').map((r) => r.text())
    expect(names[0]).toContain('Tursunov')
  })

  it('"kutilmoqda" kunlari izohi chiqadi', async () => {
    teachers.mockResolvedValue({ ...report(), to: '2026-12-10', pendingFrom: '2026-12-07' })
    const { w } = await mountView()
    expect(w.find('[data-testid="pending-note"]').text()).toContain('hali yakunlanmagan')
  })

  it('yoqilmagan o`lchov izohi (enabled=false)', async () => {
    const { w } = await mountView()
    expect(w.find('[data-testid="disabled-note"]').exists()).toBe(true)
  })

  it('nomzodlar banneri: "Ko`rib chiqish" nomzodlar sahifasiga olib boradi', async () => {
    warnings.mockResolvedValue({ warnings: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] })
    const { w, push } = await mountView()
    expect(w.find('[data-testid="candidates-banner"]').text()).toContain(
      '3 ta ogohlantirish nomzodi',
    )
    await w.find('[data-testid="candidates-review"]').trigger('click')
    expect(push).toHaveBeenCalledWith({ name: 'teacher-activity-warnings' })
  })

  it('banner yo`q: nomzod bo`lmasa', async () => {
    const { w } = await mountView()
    expect(w.find('[data-testid="candidates-banner"]').exists()).toBe(false)
  })

  it('qator bosilsa o`ng panel: trend, chegara chizig`i, sinf×fan, kechikish', async () => {
    const { w } = await mountView()
    await w.find('[data-testid="activity-row-t2"]').trigger('click')
    await flushPromises()
    expect(teacher).toHaveBeenCalledWith('t2', { from: '2026-11-30', to: '2026-12-06' })
    const pane = w.find('[data-testid="detail-pane"]')
    expect(pane.text()).toContain('Aliyev Sardor')
    expect(pane.find('[data-testid="trend-threshold"]').exists()).toBe(true)
    expect(pane.text()).toContain('Chegara: 75%')
    expect(pane.text()).toContain('7-A · Matematika')
    expect(pane.find('[data-testid="pane-lateness"]').exists()).toBe(true)
    expect(pane.find('[data-testid="pane-add-leave"]').exists()).toBe(true)
  })

  it('filtr o`zgarsa subjectId bilan qayta so`raydi; Excel shu filtr bilan', async () => {
    const { w } = await mountView()
    teachers.mockClear()
    await w.find('select[data-testid="filter-subject"]').setValue('sub1')
    await flushPromises()
    expect(teachers).toHaveBeenCalledWith(expect.objectContaining({ subjectId: 'sub1' }))
    await w.find('[data-testid="export-btn"]').trigger('click')
    expect(exportXlsx).toHaveBeenCalledWith(
      expect.objectContaining({ from: '2026-11-30', subjectId: 'sub1' }),
    )
  })

  it('davr segmenti: "Shu hafta" dushanbadan bugungacha', async () => {
    const { w } = await mountView()
    teachers.mockClear()
    await w.find('[data-testid="period-thisWeek"]').trigger('click')
    await flushPromises()
    expect(teachers).toHaveBeenCalledWith(
      expect.objectContaining({ from: '2026-12-07', to: '2026-12-10' }),
    )
  })

  it('superadmin: "Barcha maktablar" izi va maktab nomi', async () => {
    const { w } = await mountView('superadmin')
    expect(w.find('[data-testid="crumb-network"]').exists()).toBe(true)
    const school = await mountView('school_admin')
    expect(school.w.find('[data-testid="crumb-network"]').exists()).toBe(false)
  })
})
