import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import type { User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import MyActivityView from './MyActivityView.vue'

const me = vi.fn()
const myWarnings = vi.fn()
const markSeen = vi.fn()
const forbidden = vi.fn()
vi.mock('@/api/teacherActivity.api', () => ({
  teacherActivityApi: {
    me: (...a: unknown[]) => me(...a),
    myWarnings: (...a: unknown[]) => myWarnings(...a),
    markSeen: (...a: unknown[]) => markSeen(...a),
    // o'qituvchi sahifasi quyidagilarni HECH QACHON chaqirmasligi kerak
    teachers: (...a: unknown[]) => forbidden('teachers', ...a),
    teacher: (...a: unknown[]) => forbidden('teacher', ...a),
    network: (...a: unknown[]) => forbidden('network', ...a),
    warnings: (...a: unknown[]) => forbidden('warnings', ...a),
  },
}))
vi.mock('@/api/settings.api', () => ({
  settingsApi: {
    get: () =>
      Promise.resolve({
        effective: { enabled: true, minGradedPct: 70 },
        global: {},
        override: null,
      }),
  },
}))
const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const lb = { d0: 1, d1: 0, d2_3: 0, d4p: 0 }
const detail = () => ({
  teacher: { id: 'me', fullName: 'Men', isActive: true },
  from: '2026-11-30',
  to: '2026-12-06',
  mode: 'lesson',
  pendingFrom: '2026-12-07',
  summary: {
    planned: 18,
    graded: 9,
    gradedPct: 50,
    gradedByOthers: 0,
    attended: 17,
    attendedPct: 94.4,
    attendedByOthers: 0,
    gradesCount: 20,
    lateBuckets: lb,
    avgLateDays: 1.2,
    unplannedGrades: 0,
    activeDays: 4,
    noTimetable: false,
    lowData: false,
    pendingDays: 0,
  },
  lastActivityAt: null,
  lastWriteDate: null,
  weeks: [
    {
      weekStart: '2026-11-30',
      planned: 18,
      graded: 9,
      gradedPct: 50,
      attended: 17,
      attendedPct: 94.4,
      gradesCount: 20,
      avgLateDays: 1.2,
      activeDays: 4,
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
      attended: 10,
      gradedPct: 40,
      attendedPct: 100,
    },
  ],
  lateness: { buckets: lb, avgLateDays: 1.2 },
  days: [
    {
      date: '2026-12-01',
      planned: 6,
      graded: 2,
      attended: 6,
      gradesCount: 5,
      writeActions: 5,
      excluded: null,
      pending: false,
    },
    {
      date: '2026-12-02',
      planned: 6,
      graded: 6,
      attended: 6,
      gradesCount: 5,
      writeActions: 5,
      excluded: null,
      pending: false,
    },
    {
      date: '2026-12-03',
      planned: 6,
      graded: 1,
      attended: 6,
      gradesCount: 1,
      writeActions: 1,
      excluded: 'leave',
      pending: false,
    },
  ],
  lastRun: null,
})

let wrapper: VueWrapper | null = null
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T06:00:00Z'))
  localStorage.clear()
  for (const m of [me, myWarnings, markSeen, forbidden]) m.mockReset()
  me.mockResolvedValue(detail())
  myWarnings.mockResolvedValue({
    warnings: [
      {
        id: 'w1',
        weekKey: '2026-11-30',
        level: 1,
        reasons: ['graded'],
        metrics: { planned: 18, graded: 9, gradedPct: 50, attendedPct: null, avgLateDays: null },
        sentAt: '2026-12-02T05:00:00Z',
        seenAt: null,
      },
      {
        id: 'w0',
        weekKey: '2026-11-23',
        level: 1,
        reasons: ['graded'],
        metrics: { planned: 18, graded: 8, gradedPct: 44, attendedPct: null, avgLateDays: null },
        sentAt: '2026-11-25T05:00:00Z',
        seenAt: '2026-11-25T06:00:00Z',
      },
    ],
  })
  markSeen.mockResolvedValue({ id: 'w1', seenAt: '2026-12-10T06:00:00Z' })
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
    id: 'me',
    role: 'teacher',
    schoolId: 's1',
    permissions: [],
  } as unknown as User)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/m', name: 'my-activity', component: MyActivityView },
      { path: '/j', name: 'journal', component: { template: '<div />' } },
    ],
  })
  await router.push('/m')
  await router.isReady()
  wrapper = mount(MyActivityView, {
    global: { plugins: [pinia, i18n, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return { w: wrapper, router }
}

describe('Mening faolligim (o`qituvchi)', () => {
  it('faqat /me ni so`raydi; boshqa o`qituvchilar, tarmoq va nomzod API si chaqirilmaydi', async () => {
    await mountView()
    expect(me).toHaveBeenCalled()
    expect(forbidden).not.toHaveBeenCalled()
  })

  it('3 ta raqam; reyting o`rni yo`q', async () => {
    const { w } = await mountView()
    expect(w.find('[data-testid="mine-graded"]').text()).toBe('50%')
    expect(w.find('[data-testid="mine-attendance"]').text()).toBe('94%')
    expect(w.find('[data-testid="mine-active"]').text()).toBe('4')
    expect(w.text()).toContain("Baho qo'yilgan darslar")
    expect(w.text()).not.toMatch(/reyting|o'rin|Baholangan/i)
  })

  it('baho qo`yilmagan darslar: ta`til kuni chiqarilmaydi, jurnalga havola', async () => {
    const { w, router } = await mountView()
    const box = w.find('[data-testid="mine-ungraded"]')
    expect(box.text()).toContain('1-dekabr')
    expect(box.text()).not.toContain('3-dekabr')
    expect(box.text()).not.toContain('2-dekabr')
    const link = box.find('[data-testid="ungraded-2026-12-01"]')
    expect(link.attributes('href')).toBe('/j?from=2026-12-01&to=2026-12-01')
    expect(router.getRoutes().some((r) => r.name === 'journal')).toBe(true)
  })

  it('ogohlantirishlar ro`yxati; yangilari ochilganda "seen" belgilanadi', async () => {
    const { w } = await mountView()
    expect(w.find('[data-testid="mine-warning-w1"]').text()).toContain('Yangi')
    expect(w.find('[data-testid="mine-warning-w0"]').text()).not.toContain('Yangi')
    expect(markSeen).toHaveBeenCalledTimes(1)
    expect(markSeen).toHaveBeenCalledWith('w1')
  })

  it('ogohlantirish bo`lmasa bo`sh holat', async () => {
    myWarnings.mockResolvedValue({ warnings: [] })
    const { w } = await mountView()
    expect(w.find('[data-testid="mine-warnings-empty"]').exists()).toBe(true)
    expect(markSeen).not.toHaveBeenCalled()
  })
})
