import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { useAuthStore } from '@/stores/auth'
import LeadNotifyCard from './LeadNotifyCard.vue'

const api = vi.hoisted(() => ({ updateMe: vi.fn() }))
vi.mock('@/api/auth.api', () => ({ authApi: api }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }))
vi.mock('@/composables/useToast', () => ({ useToast: () => toast }))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

function mountCard(user: Record<string, unknown>) {
  useAuthStore().user = { id: 'u', ...user } as never
  return mount(LeadNotifyCard, { global: { plugins: [i18n] } })
}
beforeEach(() => {
  vi.clearAllMocks()
  setActivePinia(createPinia())
})
afterEach(() => vi.unstubAllGlobals())

describe('LeadNotifyCard (profil)', () => {
  it("faqat leads.view bo'lgan xodimga ko'rinadi; superadmin va ruxsatsizga yo'q", () => {
    expect(
      mountCard({ role: 'school_admin', permissions: ['leads.view'] })
        .find('[data-testid="lead-notify-card"]')
        .exists(),
    ).toBe(true)
    expect(
      mountCard({ role: 'teacher', permissions: [] })
        .find('[data-testid="lead-notify-card"]')
        .exists(),
    ).toBe(false)
    expect(
      mountCard({ role: 'superadmin', permissions: [] })
        .find('[data-testid="lead-notify-card"]')
        .exists(),
    ).toBe(false)
  })

  it("standart yoqiq (maydon yo'q bo'lsa ham); o'chirish PATCH {leadNotify:false} yuboradi va foydalanuvchini yangilaydi", async () => {
    api.updateMe.mockResolvedValue({
      id: 'u',
      role: 'school_admin',
      permissions: ['leads.view'],
      leadNotify: false,
    })
    const w = mountCard({ role: 'school_admin', permissions: ['leads.view'] })
    const sw = w.get('[data-testid="lead-notify-switch"] button')
    expect(sw.attributes('aria-checked')).toBe('true')
    await sw.trigger('click')
    await flushPromises()
    expect(api.updateMe).toHaveBeenCalledWith({ leadNotify: false })
    expect(useAuthStore().user?.leadNotify).toBe(false)
    expect(sw.attributes('aria-checked')).toBe('false')
    expect(toast.success).toHaveBeenCalled()
  })

  it("yoqish: leadNotify:true; xatoda toast va holat o'zgarmaydi", async () => {
    api.updateMe.mockRejectedValue(new Error('x'))
    const w = mountCard({ role: 'school_admin', permissions: ['leads.view'], leadNotify: false })
    const sw = w.get('[data-testid="lead-notify-switch"] button')
    expect(sw.attributes('aria-checked')).toBe('false')
    await sw.trigger('click')
    await flushPromises()
    expect(api.updateMe).toHaveBeenCalledWith({ leadNotify: true })
    expect(toast.error).toHaveBeenCalled()
    expect(useAuthStore().user?.leadNotify).toBe(false)
  })
})
