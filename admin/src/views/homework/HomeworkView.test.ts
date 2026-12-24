import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { homeworkApi } from '@/api/homework.api'
import { journalApi } from '@/api/journal.api'
import type { Homework, Role } from '@/api/types'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { useConfirm } from '@/composables/useConfirm'
import { useAuthStore } from '@/stores/auth'
import { todayTashkent } from '@/utils/scoring'
import { mondayOf } from '@/utils/timetable'
import HomeworkView from './HomeworkView.vue'

vi.mock('@/api/homework.api', () => ({
  homeworkApi: { list: vi.fn(), remove: vi.fn(), report: vi.fn(), download: vi.fn() },
}))
vi.mock('@/api/journal.api', () => ({ journalApi: { options: vi.fn() } }))
vi.mock('@/components/homework/HomeworkFormModal.vue', () => ({
  default: {
    props: ['open', 'homework'],
    template: '<div data-testid="form" :data-open="open" :data-id="homework?.id" />',
  },
}))

const settingsGet = vi.fn()
vi.mock('@/api/settings.api', () => ({
  settingsApi: { get: (...a: unknown[]) => settingsGet(...a) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const monday = mondayOf(todayTashkent())

const hw = (over: Partial<Homework> = {}): Homework => ({
  id: 'h1',
  classId: 'c1',
  className: '7-A',
  subjectId: 's1',
  subjectName: 'Matematika',
  teacherId: 'me',
  teacherName: 'Karimov',
  lessonDate: monday,
  dueDate: monday,
  text: '214-mashq',
  attachments: [],
  createdAt: '2030-01-01T00:00:00Z',
  canEdit: true,
  canDelete: true,
  ...over,
})

function loginAs(role: Role, permissions: string[]) {
  const auth = useAuthStore()
  auth.setSession('tok', { id: 'me', role, permissions, schoolId: 'sch' } as never)
}
const mountView = async () => {
  const w = mount(HomeworkView, {
    global: { plugins: [i18n], stubs: { teleport: true } },
    attachTo: document.body,
  })
  await flushPromises()
  return w
}

beforeEach(() => {
  vi.clearAllMocks()
  document.body.innerHTML = ''
  __resetBodyLock()
  setActivePinia(createPinia())
  settingsGet.mockResolvedValue({ effective: { enabled: true, homework: true } })
  vi.mocked(journalApi.options).mockResolvedValue({ classes: [] } as never)
  vi.mocked(homeworkApi.list).mockResolvedValue({
    from: monday,
    to: monday,
    items: [
      hw(),
      hw({
        id: 'h2',
        teacherId: 'other',
        teacherName: 'Aliyeva',
        canEdit: false,
        canDelete: false,
      }),
    ],
  })
})

describe('HomeworkView', () => {
  it("o'qituvchi: hafta, o'ziniki ajratilgan, hisobot yorlig'i yo'q", async () => {
    loginAs('teacher', ['homework.create'])
    const w = await mountView()
    expect(homeworkApi.list).toHaveBeenCalledWith({ week: monday, classId: '', subjectId: '' })
    const cards = w.findAll('[data-testid="homework-card"]')
    expect(cards.map((c) => c.attributes('data-mine'))).toEqual(['true', 'false'])
    expect(cards[1]!.text()).toContain('Aliyeva')
    expect(w.find('[data-testid="homework-tab-report"]').exists()).toBe(false)
    expect(w.find('[data-testid="homework-new"]').exists()).toBe(true)
    // Du–Sh ustunlari
    expect(w.findAll('[data-testid^="day-"]')).toHaveLength(6)
  })

  it("begona vazifada tugmalar yo'q; o'zinikini o'chirish tasdiq bilan", async () => {
    loginAs('teacher', ['homework.create'])
    vi.mocked(homeworkApi.remove).mockResolvedValue({ deleted: true })
    const w = await mountView()
    const cards = w.findAll('[data-testid="homework-card"]')
    await cards[1]!.trigger('click')
    expect(w.find('[data-testid="homework-delete"]').exists()).toBe(false)
    await cards[0]!.trigger('click')
    await w.get('[data-testid="homework-delete"]').trigger('click')
    expect(homeworkApi.remove).not.toHaveBeenCalled()
    useConfirm().settle(true)
    await flushPromises()
    expect(homeworkApi.remove).toHaveBeenCalledWith('h1')
  })

  it('tahrirlash formani shu vazifa bilan ochadi', async () => {
    loginAs('teacher', ['homework.create'])
    const w = await mountView()
    await w.findAll('[data-testid="homework-card"]')[0]!.trigger('click')
    await w.get('[data-testid="homework-edit"]').trigger('click')
    expect(w.get('[data-testid="form"]').attributes()).toMatchObject({
      'data-open': 'true',
      'data-id': 'h1',
    })
  })

  it("admin: yaratish yo'q, hisobot yorlig'i ishlaydi", async () => {
    loginAs('school_admin', ['homework.view'])
    vi.mocked(homeworkApi.report).mockResolvedValue({
      from: monday,
      to: monday,
      total: 3,
      items: [
        { teacherId: '1', teacherName: 'A', count: 3, withFiles: 1, lastLessonDate: monday },
        { teacherId: '2', teacherName: 'B', count: 0, withFiles: 0, lastLessonDate: null },
      ],
    })
    const w = await mountView()
    expect(w.find('[data-testid="homework-new"]').exists()).toBe(false)
    await w.get('[data-testid="homework-tab-report"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-testid="report-total"]').text()).toBe('3')
    expect(w.get('[data-testid="report-none"]').text()).toBe('1')
    expect(w.findAll('[data-testid="report-row"]')).toHaveLength(2)
  })

  it("superadmin maktab tanlamagan: so'rov yuborilmaydi", async () => {
    loginAs('superadmin', [])
    await mountView()
    expect(homeworkApi.list).not.toHaveBeenCalled()
  })

  it("bo'lim o'chiq: ogohlantirish, yaratish/tahrir yo'q, ko'rish va o'chirish bor", async () => {
    settingsGet.mockResolvedValue({ effective: { enabled: true, homework: false } })
    loginAs('teacher', ['homework.create'])
    const w = await mountView()
    expect(w.get('[data-testid="homework-off"]').text()).toContain("Bo'lim yoqilmagan")
    expect(w.find('[data-testid="homework-new"]').exists()).toBe(false)
    await w.findAll('[data-testid="homework-card"]')[0]!.trigger('click')
    expect(w.find('[data-testid="homework-edit"]').exists()).toBe(false)
    expect(w.find('[data-testid="homework-delete"]').exists()).toBe(true)
  })

  it("bo'lim o'chiq va vazifa yo'q: bo'sh holat", async () => {
    settingsGet.mockResolvedValue({ effective: { enabled: false, homework: true } })
    vi.mocked(homeworkApi.list).mockResolvedValue({ from: monday, to: monday, items: [] })
    loginAs('teacher', ['homework.create'])
    const w = await mountView()
    expect(w.find('[data-testid="homework-week"]').exists()).toBe(false)
    expect(w.text()).toContain("Bo'lim yoqilmagan")
  })
})
