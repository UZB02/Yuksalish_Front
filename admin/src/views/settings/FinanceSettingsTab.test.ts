import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { settingsApi } from '@/api/settings.api'
import { useConfirm } from '@/composables/useConfirm'
import { useFinanceSettingsStore } from '@/stores/financeSettings'
import { useSchoolContextStore } from '@/stores/school-context'
import { DEFAULT_FINANCE_FORM } from '@/utils/financeSettings'
import FinanceSettingsTab from './FinanceSettingsTab.vue'

vi.mock('@/api/settings.api', () => ({ settingsApi: { get: vi.fn(), save: vi.fn() } }))
enableAutoUnmount(afterEach)

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

let override: Record<string, unknown> | null
let refresh: ReturnType<typeof vi.fn>

beforeEach(() => {
  useConfirm().settle(false)
  vi.clearAllMocks()
  setActivePinia(createPinia())
  const ctx = useSchoolContextStore()
  ctx.schools = [
    {
      id: 's1',
      name: 'Maktab 1',
      slug: 'm1',
      address: null,
      phone: null,
      logoUrl: null,
      isActive: true,
      createdAt: '',
    },
  ]
  ctx.loaded = true
  ctx.schoolId = 's1'
  refresh = vi.fn().mockResolvedValue(undefined)
  useFinanceSettingsStore().refresh = refresh as never
  override = null
  vi.mocked(settingsApi.get).mockImplementation(
    async () =>
      ({
        effective: { ...DEFAULT_FINANCE_FORM, ...override },
        global: DEFAULT_FINANCE_FORM,
        override,
      }) as never,
  )
  vi.mocked(settingsApi.save).mockResolvedValue({} as never)
})

async function mountSchool() {
  const w = mount(FinanceSettingsTab, { global: { plugins: [i18n] } })
  await flushPromises()
  await w.get('[data-testid="scope-school"]').trigger('click')
  await flushPromises()
  return w
}
const dialog = async () => {
  await flushPromises()
  return useConfirm().state.options
}
const answer = async (ok: boolean) => {
  useConfirm().settle(ok)
  await flushPromises()
}
async function toggleEnabled(w: Awaited<ReturnType<typeof mountSchool>>) {
  // birinchi qator = enabled: avval maktab uchun o'zgartirish, keyin kalit
  await w.get('[data-testid="row-override"]').trigger('click')
  await w.get('[data-testid="finance-switch-enabled"] button').trigger('click')
}

describe('Moliya tabi: yoqish/o`chirish tasdig`i', () => {
  it("global qamrovda 'enabled' yo'q va izoh ko'rinadi", async () => {
    const w = mount(FinanceSettingsTab, { global: { plugins: [i18n] } })
    await flushPromises()
    expect(w.find('[data-testid="finance-switch-enabled"]').exists()).toBe(false)
    expect(w.find('[data-testid="finance-global-note"]').exists()).toBe(true)
  })

  it('false -> true: alohida danger tasdiq, amaldagi qoidalar ko`rsatiladi; tasdiqlansa saqlanadi va menyu yangilanadi', async () => {
    const w = await mountSchool()
    await toggleEnabled(w)
    await w.get('[data-testid="settings-save"]').trigger('click')
    const o = await dialog()
    expect(o.title).toBe('Moliyani yoqish')
    expect(o.variant).toBe('danger')
    expect(o.message).toContain('06:00')
    expect(o.message).toContain('catch-up')
    expect(o.message).toContain('Sen, Okt')
    expect(o.message).toContain('10-kun')
    expect(o.message).toContain('100')
    expect(o.message).toContain('yarim oy')
    await answer(true) // yoqish tasdig'i
    await dialog()
    await answer(true) // umumiy saqlash tasdig'i
    expect(settingsApi.save).toHaveBeenCalledTimes(1)
    expect(vi.mocked(settingsApi.save).mock.calls[0]![1]).toMatchObject({
      scope: 'school',
      schoolId: 's1',
      values: { enabled: true },
    })
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('yoqish tasdig`i rad etilsa saqlanmaydi', async () => {
    const w = await mountSchool()
    await toggleEnabled(w)
    await w.get('[data-testid="settings-save"]').trigger('click')
    await dialog()
    await answer(false)
    expect(settingsApi.save).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })

  it("true -> false: o'chirish tasdig'i matni", async () => {
    override = { enabled: true }
    const w = await mountSchool()
    await w.get('[data-testid="finance-switch-enabled"] button').trigger('click')
    await w.get('[data-testid="settings-save"]').trigger('click')
    const o = await dialog()
    expect(o.title).toBe("Moliyani o'chirish")
    expect(o.variant).toBe('danger')
    expect(o.message).toContain("hisoblash to'xtaydi")
    expect(o.message).toContain("ma'lumot saqlanadi")
  })

  it("oylar bo'sh bo'lsa yoqish bloklanadi (dialog ochilmaydi, saqlanmaydi)", async () => {
    override = { billableMonths: [] }
    const w = await mountSchool()
    await w.get('[data-testid="row-override"]').trigger('click') // enabled birinchi qator
    await w.get('[data-testid="finance-switch-enabled"] button').trigger('click')
    // oylar override qilinganini ta'minlaymiz: bo'sh oylar validatsiya xatosi ham beradi
    await w.get('[data-testid="settings-save"]').trigger('click')
    await flushPromises()
    expect(settingsApi.save).not.toHaveBeenCalled()
    expect(useConfirm().state.open).toBe(false)
  })
})
