import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import type { Role, User } from '@/api/types'
import { useConfirm } from '@/composables/useConfirm'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'
import WarningCandidatesView from './WarningCandidatesView.vue'

const warnings = vi.fn()
const sendWarning = vi.fn()
const dismissWarning = vi.fn()
const evaluate = vi.fn()
vi.mock('@/api/teacherActivity.api', () => ({
  teacherActivityApi: {
    warnings: (...a: unknown[]) => warnings(...a),
    sendWarning: (...a: unknown[]) => sendWarning(...a),
    dismissWarning: (...a: unknown[]) => dismissWarning(...a),
    evaluate: (...a: unknown[]) => evaluate(...a),
  },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const W = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  teacherId: `t-${id}`,
  teacherName: `O'qituvchi ${id}`,
  weekKey: '2026-12-07',
  level: 1,
  reasons: ['graded'],
  metrics: { planned: 18, graded: 9, gradedPct: 50, attendedPct: null, avgLateDays: 1.5 },
  status: 'candidate',
  decidedBy: null,
  decidedAt: null,
  dismissReason: null,
  sentAt: null,
  seenAt: null,
  createdAt: '2026-12-10T04:00:00Z',
  ...over,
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
      { path: '/wk', name: 'teacher-activity-weeks', component: { template: '<div />' } },
      { path: '/w', name: 'teacher-activity-warnings', component: WarningCandidatesView },
      { path: '/a', name: 'teacher-activity', component: empty },
      { path: '/c', name: 'teacher-activity-calendar', component: empty },
      { path: '/n', name: 'teacher-activity-network', component: empty },
    ],
  })
  await router.push('/w')
  await router.isReady()
  wrapper = mount(WarningCandidatesView, {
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
  for (const m of [warnings, sendWarning, dismissWarning, evaluate]) m.mockReset()
  warnings.mockResolvedValue({
    warnings: [W('w1'), W('w2', { level: 3, reasons: ['graded', 'late'] })],
  })
  sendWarning.mockResolvedValue(W('w1', { status: 'sent' }))
  dismissWarning.mockResolvedValue(W('w1', { status: 'dismissed' }))
})
afterEach(() => {
  useConfirm().settle(false)
  vi.useRealTimers()
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('Ogohlantirish nomzodlari', () => {
  it('standart holat: kutilayotganlar; muzlatilgan raqamlar va sabablar ko`rinadi', async () => {
    const w = await mountView()
    expect(warnings).toHaveBeenCalledWith({ status: 'candidate', weekKey: undefined })
    const t = w.text()
    expect(t).toContain("O'qituvchi w1")
    expect(t).toContain('7–13-dekabr')
    expect(t).toContain('9/18')
    expect(t).toContain('3-daraja')
    expect(t).toContain('Kechikish')
    // "Baholangan" so'zi ishlatilmaydi
    expect(t).not.toMatch(/Baholangan/)
  })

  it('sabab bo`lgan ko`rsatkich ajratiladi; hammasi kutilmoqda bo`lsa holat ustuni yo`q', async () => {
    const w = await mountView()
    expect(w.get('[data-testid="wm-graded-w1"]').classes()).toContain('text-danger')
    expect(w.get('[data-testid="wm-late-w1"]').classes()).not.toContain('text-danger')
    expect(w.get('[data-testid="wm-late-w2"]').classes()).toContain('text-danger')
    expect(w.findAll('thead th').map((th) => th.text())).not.toContain('Holat')
  })

  it('"Yuborish": tasdiq modali, tasdiqlansa API chaqiriladi va ro`yxat yangilanadi', async () => {
    const w = await mountView()
    warnings.mockClear()
    await w.find('[data-testid="send-w1"]').trigger('click')
    expect(useConfirm().state.open).toBe(true)
    expect(sendWarning).not.toHaveBeenCalled()
    useConfirm().settle(true)
    await flushPromises()
    expect(sendWarning).toHaveBeenCalledWith('w1')
    expect(warnings).toHaveBeenCalledTimes(1)
  })

  it('"Yuborish": tasdiq rad etilsa API chaqirilmaydi', async () => {
    const w = await mountView()
    await w.find('[data-testid="send-w1"]').trigger('click')
    useConfirm().settle(false)
    await flushPromises()
    expect(sendWarning).not.toHaveBeenCalled()
  })

  it('409: tushunarli xabar va ro`yxat qayta yuklanadi', async () => {
    sendWarning.mockRejectedValue(
      new ApiError('CONFLICT', 'Ogohlantirish allaqachon hal qilingan', 409),
    )
    const w = await mountView()
    warnings.mockClear()
    await w.find('[data-testid="send-w1"]').trigger('click')
    useConfirm().settle(true)
    await flushPromises()
    expect(warnings).toHaveBeenCalledTimes(1)
    // toast xabari
    const { useToast } = await import('@/composables/useToast')
    expect(useToast().toasts.some((x) => x.message.includes('allaqachon hal qilingan'))).toBe(true)
  })

  it('404: topilmadi xabari va ro`yxat yangilanadi', async () => {
    sendWarning.mockRejectedValue(new ApiError('NOT_FOUND', 'x', 404))
    const w = await mountView()
    warnings.mockClear()
    await w.find('[data-testid="send-w1"]').trigger('click')
    useConfirm().settle(true)
    await flushPromises()
    expect(warnings).toHaveBeenCalledTimes(1)
    const { useToast } = await import('@/composables/useToast')
    expect(useToast().toasts.some((x) => x.message.includes('topilmadi'))).toBe(true)
  })

  it('"Rad etish": sabab majburiy, 200 belgidan oshmaydi', async () => {
    const w = await mountView()
    await w.find('[data-testid="dismiss-w1"]').trigger('click')
    await flushPromises()
    const form = document.body.querySelector('#dismiss-form') as HTMLFormElement
    form.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()
    expect(dismissWarning).not.toHaveBeenCalled()
    expect(document.body.querySelector('[data-testid="dismiss-error"]')?.textContent).toContain(
      'sababini kiriting',
    )
    const ta = document.body.querySelector('[data-testid="dismiss-reason"]') as HTMLTextAreaElement
    expect(ta.maxLength).toBe(200)
    ta.value = '  Kasal bo`lgan  '
    ta.dispatchEvent(new Event('input'))
    form.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()
    expect(dismissWarning).toHaveBeenCalledWith('w1', 'Kasal bo`lgan')
  })

  it('yuborilgan/rad etilganlarda amal tugmalari yo`q', async () => {
    warnings.mockResolvedValue({
      warnings: [
        W('w1', { status: 'sent', sentAt: '2026-12-10T05:00:00Z' }),
        W('w2', { status: 'dismissed', dismissReason: 'Kasal' }),
      ],
    })
    const w = await mountView()
    expect(w.find('[data-testid="send-w1"]').exists()).toBe(false)
    expect(w.find('[data-testid="dismiss-w2"]').exists()).toBe(false)
    expect(w.text()).toContain('Kasal')
  })

  it('"Haftani qayta baholash" faqat superadminga', async () => {
    let w = await mountView('school_admin')
    expect(w.find('[data-testid="evaluate-open"]').exists()).toBe(false)
    w.unmount()
    w = await mountView('superadmin')
    expect(w.find('[data-testid="evaluate-open"]').exists()).toBe(true)
  })

  it('qayta baholash: hafta bilan chaqiriladi', async () => {
    evaluate.mockResolvedValue({
      skipped: null,
      weekKey: '2026-11-30',
      created: 2,
      candidates: 2,
      sent: 0,
    })
    const w = await mountView('superadmin')
    await w.find('[data-testid="evaluate-open"]').trigger('click')
    await flushPromises()
    ;(document.body.querySelector('[data-testid="evaluate-confirm"]') as HTMLButtonElement).click()
    await flushPromises()
    expect(evaluate).toHaveBeenCalledWith('2026-11-30')
  })

  it('maktab tanlanmagan superadmin: so`rov yo`q, tanlash taklifi', async () => {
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
        { path: '/wk', name: 'teacher-activity-weeks', component: { template: '<div />' } },
        { path: '/', name: 'teacher-activity-warnings', component: WarningCandidatesView },
        { path: '/a', name: 'teacher-activity', component: { template: '<div />' } },
        { path: '/c', name: 'teacher-activity-calendar', component: { template: '<div />' } },
        { path: '/n', name: 'teacher-activity-network', component: { template: '<div />' } },
      ],
    })
    await router.push('/')
    wrapper = mount(WarningCandidatesView, { global: { plugins: [pinia, i18n, router] } })
    await flushPromises()
    expect(warnings).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Maktabni tanlang')
  })
})
