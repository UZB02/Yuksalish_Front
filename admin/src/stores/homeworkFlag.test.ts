import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { timetableApi } from '@/api/timetable.api'
import TodayLessons from '@/components/timetable/TodayLessons.vue'
import { NAV_ITEMS } from '@/constants/navigation'
import { accessContext, canAccess } from '@/router/guards'
import { useAuthStore } from '@/stores/auth'
import { useHomeworkFlagStore } from '@/stores/homeworkFlag'
import { useSchoolContextStore } from '@/stores/school-context'

const get = vi.fn()
vi.mock('@/api/settings.api', () => ({ settingsApi: { get: (...a: unknown[]) => get(...a) } }))
vi.mock('@/api/timetable.api', () => ({ timetableApi: { myToday: vi.fn() } }))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const parents = (enabled: boolean, homework: boolean) =>
  get.mockImplementation(async (kind: string) => ({
    effective: kind === 'parents' ? { enabled, homework } : { enabled: false },
  }))

const teacher = () =>
  useAuthStore().setSession('tok', {
    id: 'me',
    role: 'teacher',
    permissions: ['homework.create'],
    schoolId: 'sch',
  } as never)

/** Menyu bandi ko'rinadimi (AppSidebar ishlatadigan qoida) */
function inMenu() {
  return canAccess(
    accessContext(),
    NAV_ITEMS.find((i) => i.name === 'homework')!,
  )
}

async function lessonButton() {
  vi.mocked(timetableApi.myToday).mockResolvedValue({
    date: '2030-12-24',
    attendanceMode: 'daily',
    working: true,
    hasTimetable: true,
    lessons: [
      {
        date: '2030-12-24',
        lessonNo: 3,
        classId: 'c1',
        class: { id: 'c1', name: '7-A' },
        subjectId: 's1',
        subject: { id: 's1', name: 'Matematika' },
        room: null,
        source: 'timetable',
        overrideType: null,
        substitute: false,
        cancelled: false,
        status: 'none',
        markedStudents: 0,
        totalStudents: 1,
      },
    ],
  })
  const w = mount(TodayLessons, {
    global: { plugins: [i18n], stubs: { RouterLink: RouterLinkStub } },
  })
  await flushPromises()
  return w.find('[data-testid="lesson-homework"]').exists()
}

beforeEach(() => {
  get.mockReset()
  setActivePinia(createPinia())
})

describe("uy vazifasi bo'limi bayrog'i", () => {
  it.each([
    [true, false],
    [false, true],
  ])("o'chiq (kabinet=%s, homework=%s): menyu va tugma yo'q", async (enabled, homework) => {
    parents(enabled, homework)
    teacher()
    inMenu()
    await flushPromises()
    expect(inMenu()).toBe(false)
    expect(await lessonButton()).toBe(false)
  })

  it('yoqiq: menyu va tugma bor, sozlama bir marta olinadi', async () => {
    parents(true, true)
    teacher()
    inMenu()
    await flushPromises()
    expect(inMenu()).toBe(true)
    expect(await lessonButton()).toBe(true)
    expect(get.mock.calls.filter((c) => c[0] === 'parents')).toHaveLength(1)
  })

  it('superadmin: maktab almashganda qayta yuklanadi', async () => {
    useAuthStore().setSession('tok', { id: 'sa', role: 'superadmin', permissions: [] } as never)
    const school = useSchoolContextStore()
    parents(true, true)
    school.schoolId = 'A'
    const flag = useHomeworkFlagStore()
    await flushPromises()
    expect(flag.enabled).toBe(true)
    parents(true, false)
    school.schoolId = 'B'
    await flushPromises()
    expect(get).toHaveBeenLastCalledWith('parents', 'B')
    expect(flag.disabled).toBe(true)
  })
})
