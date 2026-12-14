import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import type { Role, User } from '@/api/types'
import { useConfirm } from '@/composables/useConfirm'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'
import CalendarLeavesView from './CalendarLeavesView.vue'

const calendar = vi.fn()
const leaves = vi.fn()
const createCalendar = vi.fn()
const removeCalendar = vi.fn()
const createLeave = vi.fn()
vi.mock('@/api/teacherActivity.api', () => ({
  teacherActivityApi: {
    calendar: (...a: unknown[]) => calendar(...a),
    leaves: (...a: unknown[]) => leaves(...a),
    createCalendar: (...a: unknown[]) => createCalendar(...a),
    updateCalendar: vi.fn(),
    removeCalendar: (...a: unknown[]) => removeCalendar(...a),
    createLeave: (...a: unknown[]) => createLeave(...a),
    updateLeave: vi.fn(),
    removeLeave: vi.fn(),
  },
}))
vi.mock('@/api/teachers.api', () => ({
  teachersApi: {
    list: () => Promise.resolve({ items: [{ id: 't1', fullName: 'Karimova Dilnoza' }] }),
  },
}))
const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const entries = [
  {
    id: 'g1',
    scope: 'global',
    schoolId: null,
    from: '2026-12-31',
    to: '2027-01-02',
    kind: 'holiday',
    title: 'Yangi yil',
    createdBy: null,
    createdAt: '',
  },
  {
    id: 'm1',
    scope: 'school',
    schoolId: 's1',
    from: '2026-12-20',
    to: '2026-12-21',
    kind: 'other',
    title: 'Maktab kuni',
    createdBy: null,
    createdAt: '',
  },
]

let wrapper: VueWrapper | null = null
async function mountView(role: Role) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('t', {
    id: 'u',
    role,
    schoolId: role === 'superadmin' ? null : 's1',
    permissions: ['teachers.activity'],
  } as unknown as User)
  if (role === 'superadmin') useSchoolContextStore().select('s1')
  const empty = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/c', name: 'teacher-activity-calendar', component: CalendarLeavesView },
      { path: '/a', name: 'teacher-activity', component: empty },
      { path: '/wk', name: 'teacher-activity-weeks', component: { template: '<div />' } },
      { path: '/w', name: 'teacher-activity-warnings', component: empty },
    ],
  })
  await router.push('/c')
  await router.isReady()
  wrapper = mount(CalendarLeavesView, {
    global: { plugins: [pinia, i18n, router] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T06:00:00Z'))
  localStorage.clear()
  for (const m of [calendar, leaves, createCalendar, removeCalendar, createLeave]) m.mockReset()
  calendar.mockResolvedValue(entries)
  leaves.mockResolvedValue([
    {
      id: 'l1',
      teacherId: 't1',
      teacherName: 'Karimova Dilnoza',
      from: '2026-12-01',
      to: '2026-12-03',
      reason: 'Kasal',
      createdBy: null,
      createdAt: '',
    },
  ])
  createCalendar.mockResolvedValue(entries[0])
  removeCalendar.mockResolvedValue({ id: 'm1' })
  createLeave.mockResolvedValue({})
})
afterEach(() => {
  useConfirm().settle(false)
  vi.useRealTimers()
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('Kalendar va ta`tillar', () => {
  it('maktab admini: global yozuv "Global" belgisi bilan, faqat o`qish; maktab yozuvi tahrirlanadi', async () => {
    const w = await mountView('school_admin')
    expect(w.find('[data-testid="scope-g1"]').text()).toBe('Global')
    expect(w.find('[data-testid="calendar-edit-g1"]').exists()).toBe(false)
    expect(w.find('[data-testid="calendar-delete-g1"]').exists()).toBe(false)
    expect(w.find('[data-testid="calendar-readonly-g1"]').exists()).toBe(true)
    expect(w.find('[data-testid="calendar-edit-m1"]').exists()).toBe(true)
    expect(w.find('[data-testid="calendar-delete-m1"]').exists()).toBe(true)
  })

  it('superadmin: global yozuvni ham tahrirlaydi', async () => {
    const w = await mountView('superadmin')
    expect(w.find('[data-testid="calendar-edit-g1"]').exists()).toBe(true)
    expect(w.find('[data-testid="calendar-delete-g1"]').exists()).toBe(true)
  })

  it('maktab admini yangi yozuvni "school" qamrovida yaratadi', async () => {
    const w = await mountView('school_admin')
    await w.find('[data-testid="calendar-add"]').trigger('click')
    await flushPromises()
    const title = document.body.querySelector('[data-testid="calendar-title"]') as HTMLInputElement
    title.value = 'Bahor ta`tili'
    title.dispatchEvent(new Event('input'))
    ;(document.body.querySelector('#calendar-form') as HTMLFormElement).dispatchEvent(
      new Event('submit', { cancelable: true }),
    )
    await flushPromises()
    expect(createCalendar).toHaveBeenCalledWith({
      scope: 'school',
      from: '2026-12-10',
      to: '2026-12-10',
      kind: 'holiday',
      title: 'Bahor ta`tili',
    })
  })

  it('o`chirish tasdiqdan keyin', async () => {
    const w = await mountView('school_admin')
    await w.find('[data-testid="calendar-delete-m1"]').trigger('click')
    expect(removeCalendar).not.toHaveBeenCalled()
    useConfirm().settle(true)
    await flushPromises()
    expect(removeCalendar).toHaveBeenCalledWith('m1')
  })

  it('ta`tillar tabi: ro`yxat va yangi ta`til (o`qituvchi, sana)', async () => {
    const w = await mountView('school_admin')
    await w.find('[data-testid="tab-leaves"]').trigger('click')
    expect(w.find('[data-testid="leaves-table"]').text()).toContain('Karimova Dilnoza')
    await w.find('[data-testid="leave-add"]').trigger('click')
    await flushPromises()
    const sel = document.body.querySelector('select') as HTMLSelectElement
    sel.value = 't1'
    sel.dispatchEvent(new Event('change'))
    await flushPromises()
    ;(document.body.querySelector('#leave-form') as HTMLFormElement).dispatchEvent(
      new Event('submit', { cancelable: true }),
    )
    await flushPromises()
    expect(createLeave).toHaveBeenCalledWith({
      teacherId: 't1',
      from: '2026-12-10',
      to: '2026-12-10',
    })
  })
})
