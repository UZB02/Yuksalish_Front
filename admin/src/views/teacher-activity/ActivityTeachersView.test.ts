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
  subjects: ['Matematika', 'Fizika'],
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
      { path: '/j', name: 'journal', component: { template: '<div />' } },
      { path: '/wk', name: 'teacher-activity-weeks', component: { template: '<div />' } },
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
  it("standart davr o'tgan hafta; umumiy foiz, taqsimot va 'Baho qo'yilgan darslar' nomi", async () => {
    const { w } = await mountView()
    expect(teachers).toHaveBeenCalledWith(
      expect.objectContaining({ from: '2026-11-30', to: '2026-12-06' }),
    )
    const t = w.text()
    expect(t).toContain("Baho qo'yilgan darslar")
    expect(t).toContain("Jadvaldagi darslarning nechtasida kamida 1 ta baho qo'yilgan")
    expect(t).not.toMatch(/Baholangan/)
    expect(w.find('[data-testid="kpi-graded"]').text()).toBe('75%')
    // eski 4 KPI yo'q
    expect(w.find('[data-testid="kpi-low"]').exists()).toBe(false)
    expect(w.find('[data-testid="activity-kpis"]').exists()).toBe(false)
    // chegara 75%: t1 yaxshi, t2 (50%) o'rtacha; kam ma'lumot va jadvalsiz chiziqdan tashqarida
    expect(w.find('[data-testid="dist-leg-good"]').text()).toContain('Yaxshi 1')
    expect(w.find('[data-testid="dist-leg-mid"]').text()).toContain('50–74%')
    expect(w.find('[data-testid="dist-extra-lowData"]').text()).toContain("Kam ma'lumot 1")
    expect(w.find('[data-testid="dist-extra-nott"]').text()).toContain('Jadvalsiz 1')
  })

  it("bo'lak va legend bosilsa jadval filtrlanadi, qayta bosilsa bekor", async () => {
    const { w } = await mountView()
    await w.find('[data-testid="dist-seg-mid"]').trigger('click')
    let rows = w.findAll('[data-testid^="activity-row-"]')
    expect(rows).toHaveLength(1)
    expect(rows[0]!.text()).toContain('Aliyev Sardor')
    expect(w.find('[data-testid="dist-seg-mid"]').attributes('aria-pressed')).toBe('true')
    await w.find('[data-testid="dist-leg-mid"]').trigger('click')
    expect(w.findAll('[data-testid^="activity-row-"]')).toHaveLength(4)
    await w.find('[data-testid="dist-extra-nott"]').trigger('click')
    rows = w.findAll('[data-testid^="activity-row-"]')
    expect(rows.map((r) => r.text()).join()).toContain('Tursunov')
    expect(rows).toHaveLength(1)
    await w.find('[data-testid="filter-clear"]').trigger('click')
    expect(w.findAll('[data-testid^="activity-row-"]')).toHaveLength(4)
  })

  it("nofaol o'qituvchilar: standart includeInactive=false, belgilansa true", async () => {
    const { w } = await mountView()
    expect(teachers).toHaveBeenCalledWith(expect.objectContaining({ includeInactive: false }))
    teachers.mockClear()
    await w.find('[data-testid="show-inactive"] input').setValue(true)
    await flushPromises()
    expect(teachers).toHaveBeenCalledWith(expect.objectContaining({ includeInactive: true }))
  })

  it('davomat ustuni faqat dars rejimida', async () => {
    const { w } = await mountView()
    expect(w.find('[data-testid="sort-attended"]').exists()).toBe(true)
    wrapper?.unmount()
    teachers.mockResolvedValue({ ...report(), mode: 'daily' })
    const daily = await mountView()
    expect(daily.w.find('[data-testid="sort-attended"]').exists()).toBe(false)
    expect(daily.w.text()).not.toContain('Davomat')
  })

  it("qatorda fanlar va nisbiy oxirgi faollik (title'da aniq vaqt)", async () => {
    teachers.mockResolvedValue({
      ...report(),
      teachers: [
        row('t1', 'Karimova Dilnoza', 18, 18, { lastActivityAt: '2026-12-10T05:00:00Z' }),
        row('t2', 'Aliyev Sardor', 20, 10),
        row('t3', 'Qodirova Madina', 5, 1, { lastActivityAt: '2026-12-01T05:00:00Z' }),
      ],
    })
    const { w } = await mountView()
    const r1 = w.find('[data-testid="activity-row-t1"]')
    expect(r1.find('[data-testid="row-subjects"]').text()).toBe('Matematika · Fizika')
    expect(r1.find('[data-testid="row-last"]').text()).toBe('bugun')
    expect(w.find('[data-testid="activity-row-t2"] [data-testid="row-last"]').text()).toBe('kecha')
    const old = w.find('[data-testid="activity-row-t3"] [data-testid="row-last"]')
    expect(old.text()).toBe('9 kun oldin')
    expect(old.classes()).toContain('text-danger')
    expect(old.attributes('title')).toContain('01.12')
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

  it("o'ng doimiy panel yo'q; qator bosilsa drawer: trend, chegara, sinf×fan, kechikish, jurnal", async () => {
    const { w, push } = await mountView()
    expect(w.find('[data-testid="pane-placeholder"]').exists()).toBe(false)
    expect(document.querySelector('[data-testid="detail-drawer"]')).toBeNull()
    await w.find('[data-testid="activity-row-t2"]').trigger('click')
    await flushPromises()
    expect(teacher).toHaveBeenCalledWith('t2', { from: '2026-11-30', to: '2026-12-06' })
    const drawer = document.querySelector('[data-testid="detail-drawer"]') as HTMLElement
    expect(drawer.getAttribute('role')).toBe('dialog')
    expect(drawer.getAttribute('aria-modal')).toBe('true')
    const text = drawer.textContent ?? ''
    expect(text).toContain('Aliyev Sardor')
    expect(text).toContain('Chegara: 75%')
    expect(text).toContain('7-A · Matematika')
    expect(drawer.querySelector('[data-testid="trend-threshold"]')).not.toBeNull()
    expect(drawer.querySelector('[data-testid="pane-lateness"]')).not.toBeNull()
    expect(drawer.querySelector('[data-testid="pane-add-leave"]')).not.toBeNull()
    ;(drawer.querySelector('[data-testid="pane-journal"]') as HTMLElement).click()
    expect(push).toHaveBeenCalledWith({
      name: 'journal',
      query: expect.objectContaining({ classId: 'c1', subjectId: 'sub1', teacherId: 't2' }),
    })
  })

  it('drawer: Esc, fon va yopish tugmasi yopadi', async () => {
    const { w } = await mountView()
    const open = async () => {
      await w.find('[data-testid="activity-row-t2"]').trigger('click')
      await flushPromises()
      expect(document.querySelector('[data-testid="detail-drawer"]')).not.toBeNull()
    }
    const closed = async () => {
      await flushPromises()
      await vi.dynamicImportSettled()
      expect(document.querySelector('[data-testid="detail-drawer-root"]')).toBeNull()
    }
    await open()
    document
      .querySelector('[data-testid="detail-drawer-root"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await closed()
    await open()
    ;(document.querySelector('[data-testid="drawer-close"]') as HTMLElement).click()
    await closed()
    await open()
    document
      .querySelector('[data-testid="detail-drawer-root"]')!
      .dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await closed()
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
