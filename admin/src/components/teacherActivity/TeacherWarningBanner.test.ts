import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import TeacherWarningBanner from './TeacherWarningBanner.vue'

const myWarnings = vi.fn()
vi.mock('@/api/teacherActivity.api', () => ({
  teacherActivityApi: { myWarnings: (...a: unknown[]) => myWarnings(...a) },
}))
const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

async function mountBanner(role: Role) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('t', {
    id: 'u',
    role,
    schoolId: 's1',
    permissions: [],
  } as unknown as User)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/m', name: 'my-activity', component: { template: '<div />' } },
    ],
  })
  await router.push('/')
  const w = mount(TeacherWarningBanner, { global: { plugins: [pinia, i18n, router] } })
  await flushPromises()
  return w
}

beforeEach(() => myWarnings.mockReset())

describe("O'qituvchi layoutidagi ogohlantirish banneri", () => {
  it('seenAt yo`q ogohlantirish bo`lsa ko`rinadi va "Mening faolligim" ga havola', async () => {
    myWarnings.mockResolvedValue({
      warnings: [
        { id: 'a', seenAt: null },
        { id: 'b', seenAt: '2026-12-01T00:00:00Z' },
      ],
    })
    const w = await mountBanner('teacher')
    expect(w.find('[data-testid="warning-banner"]').text()).toContain('1 ta yangi ogohlantirish')
    expect(w.find('[data-testid="warning-banner-link"]').attributes('href')).toBe('/m')
  })

  it('hammasi ko`rilgan bo`lsa ko`rinmaydi', async () => {
    myWarnings.mockResolvedValue({ warnings: [{ id: 'b', seenAt: '2026-12-01T00:00:00Z' }] })
    const w = await mountBanner('teacher')
    expect(w.find('[data-testid="warning-banner"]').exists()).toBe(false)
  })

  it('o`qituvchi bo`lmaganlarda so`rov ham yuborilmaydi', async () => {
    const w = await mountBanner('school_admin')
    expect(myWarnings).not.toHaveBeenCalled()
    expect(w.find('[data-testid="warning-banner"]').exists()).toBe(false)
  })
})
