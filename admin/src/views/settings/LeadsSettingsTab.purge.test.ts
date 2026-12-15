import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { settingsApi } from '@/api/settings.api'
import { useConfirm } from '@/composables/useConfirm'
import { useAuthStore } from '@/stores/auth'
import { useLeadsSettingsStore } from '@/stores/leadsSettings'
import { useSchoolContextStore } from '@/stores/school-context'
import { DEFAULT_LEADS_FORM } from '@/utils/leadsSettings'
import LeadsSettingsTab from './LeadsSettingsTab.vue'

const api = vi.hoisted(() => ({ purgePreview: vi.fn() }))
vi.mock('@/api/leads.api', async (orig) => ({
  ...(await orig<typeof import('@/api/leads.api')>()),
  leadsApi: { purgePreview: (...a: unknown[]) => api.purgePreview(...a) },
}))
vi.mock('@/api/settings.api', () => ({ settingsApi: { get: vi.fn(), save: vi.fn() } }))
enableAutoUnmount(afterEach)
const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const GLOBAL = {
  ...DEFAULT_LEADS_FORM,
  enabled: true,
  lostReasons: ['Narx qimmat'],
}
const PREVIEW = {
  enabled: false,
  stale: 1,
  lost: 3,
  won: 2,
  total: 6,
  retentionDays: 365,
  wonRetentionDays: 90,
  staleDays: 365,
}
let override: Record<string, unknown> | null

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
  useLeadsSettingsStore().refresh = vi.fn().mockResolvedValue(undefined) as never
  override = null
  vi.mocked(settingsApi.get).mockImplementation(
    async () => ({ effective: { ...GLOBAL, ...override }, global: GLOBAL, override }) as never,
  )
  vi.mocked(settingsApi.save).mockResolvedValue({ global: GLOBAL, override: null } as never)
  api.purgePreview.mockReset()
  api.purgePreview.mockResolvedValue(PREVIEW)
})

async function mountTab(role: 'superadmin' | 'school_admin') {
  useAuthStore().user = { id: 'u', role, permissions: ['leads.manage'], schoolId: 's1' } as never
  const w = mount(LeadsSettingsTab, { global: { plugins: [i18n] }, attachTo: document.body })
  await flushPromises()
  return w
}
type W = Awaited<ReturnType<typeof mountTab>>
const tid = (w: W, id: string) => w.find(`[data-testid="${id}"]`)
async function toSchoolScope(w: W) {
  await tid(w, 'scope-school').trigger('click')
  await flushPromises()
}
/** Sozlama qatorini (kalit tartibi bo'yicha) "Maktab uchun o'zgartirish" ga o'tkazadi */
async function overrideRow(w: W, section: string, index: number) {
  await w
    .findAll(`[data-testid="leads-section-${section}"] [data-testid="row-override"]`)
    [index]!.trigger('click')
}
const clickSave = async (w: W) => {
  await tid(w, 'settings-save').trigger('click')
  await flushPromises()
}

describe('Lidlar sozlamalari: Ma`lumotni saqlash (L7)', () => {
  it("maktab admini: muddatlar tahrirlanadi, tozalash kaliti yo'q - faqat holat; preview o'chiq holatda ham ko'rinadi", async () => {
    const w = await mountTab('school_admin')
    expect(tid(w, 'leads-section-retention').exists()).toBe(true)
    expect(tid(w, 'leads-retention').exists()).toBe(true)
    expect(tid(w, 'leads-won-retention').exists()).toBe(true)
    expect(tid(w, 'leads-stale').exists()).toBe(true)
    expect(tid(w, 'leads-switch-purgeEnabled').exists()).toBe(false)
    expect(tid(w, 'leads-purge-status').text()).toContain("Tozalash o'chiq")
    expect(tid(w, 'leads-purge-status').text()).toContain('superadmin')
    // o'z maktabi: schoolId yuborilmaydi
    expect(api.purgePreview).toHaveBeenCalledWith(undefined)
    expect(tid(w, 'purge-preview-line').text()).toBe(
      'Keyingi tozalashda: rad etilgan 3, qabul qilingan 2, eskirgan 1.',
    )
    expect(tid(w, 'purge-count-total').text()).toBe('6')
    expect(tid(w, 'purge-preview-state').text()).toContain("o'chiq")
  })

  it("maktab admini saqlaganda purgeEnabled yuborilmaydi; faqat o'zgargan muddat override", async () => {
    const w = await mountTab('school_admin')
    await overrideRow(w, 'retention', 2) // staleDays
    await tid(w, 'leads-stale').setValue('400')
    await clickSave(w)
    useConfirm().settle(true)
    await flushPromises()
    expect(settingsApi.save).toHaveBeenCalledTimes(1)
    const payload = vi.mocked(settingsApi.save).mock.calls[0]![1] as { values: object }
    expect(payload).toEqual({ scope: 'school', values: { staleDays: 400 } })
    expect(payload.values).not.toHaveProperty('purgeEnabled')
  })

  it('muddat chegarasi: eskirish 30 kundan kam bo`lsa saqlash bloklanadi', async () => {
    const w = await mountTab('school_admin')
    await overrideRow(w, 'retention', 2)
    await tid(w, 'leads-stale').setValue('10')
    expect(w.text()).toContain('30 dan 3650 gacha')
    expect(tid(w, 'settings-save').attributes('disabled')).toBeDefined()
    await tid(w, 'leads-won-retention').setValue('0')
    // won uchun override yo'q: qiymat o'zgarmaydi, lekin staleDays xatosi saqlashni bloklaydi
    expect(settingsApi.save).not.toHaveBeenCalled()
  })

  it("superadmin umumiy rejimda: tozalash kaliti yo'q (faqat maktab bo'yicha), preview yo'q", async () => {
    const w = await mountTab('superadmin')
    expect(tid(w, 'leads-purge-global-note').exists()).toBe(true)
    expect(tid(w, 'leads-switch-purgeEnabled').exists()).toBe(false)
    expect(tid(w, 'purge-preview').exists()).toBe(false)
    expect(api.purgePreview).not.toHaveBeenCalled()
  })

  it("superadmin maktab rejimida: kalit bor, preview shu maktab uchun so'raladi", async () => {
    const w = await mountTab('superadmin')
    await toSchoolScope(w)
    expect(tid(w, 'leads-switch-purgeEnabled').exists()).toBe(true)
    expect(api.purgePreview).toHaveBeenCalledWith('s1')
    expect(tid(w, 'purge-preview-line').exists()).toBe(true)
  })

  it('yoqish: alohida tasdiq oynasi (qaytarib bo`lmaydi, sonlar bilan); rad etilsa saqlanmaydi', async () => {
    const w = await mountTab('superadmin')
    await toSchoolScope(w)
    await overrideRow(w, 'retention', 3)
    await tid(w, 'leads-switch-purgeEnabled').find('button').trigger('click')
    await clickSave(w)
    const { state } = useConfirm()
    expect(state.open).toBe(true)
    expect(state.options.title).toBe('Avtomatik tozalashni yoqish')
    expect(state.options.message).toContain("QAYTARIB BO'LMAYDI")
    expect(state.options.message).toContain(
      'jami 6 ta (rad etilgan 3, qabul qilingan 2, eskirgan 1)',
    )
    expect(state.options.variant).toBe('danger')
    useConfirm().settle(false)
    await flushPromises()
    expect(settingsApi.save).not.toHaveBeenCalled()
  })

  it('yoqish tasdiqlansa: umumiy tasdiqdan keyin purgeEnabled=true saqlanadi', async () => {
    const w = await mountTab('superadmin')
    await toSchoolScope(w)
    await overrideRow(w, 'retention', 3)
    await tid(w, 'leads-switch-purgeEnabled').find('button').trigger('click')
    await clickSave(w)
    useConfirm().settle(true) // yoqish tasdig'i
    await flushPromises()
    expect(settingsApi.save).not.toHaveBeenCalled()
    expect(useConfirm().state.open).toBe(true) // endi umumiy saqlash tasdig'i
    expect(useConfirm().state.options.message).toContain('Avtomatik tozalash yoqilgan')
    useConfirm().settle(true)
    await flushPromises()
    expect(settingsApi.save).toHaveBeenCalledWith('leads', {
      scope: 'school',
      schoolId: 's1',
      values: { purgeEnabled: true },
    })
  })

  it('muddatlar bilan birga yoqish bloklanadi: avval muddatlarni saqlash kerak', async () => {
    const w = await mountTab('superadmin')
    await toSchoolScope(w)
    await overrideRow(w, 'retention', 3)
    await overrideRow(w, 'retention', 0)
    await tid(w, 'leads-switch-purgeEnabled').find('button').trigger('click')
    await tid(w, 'leads-retention').setValue('200')
    await clickSave(w)
    expect(useConfirm().state.open).toBe(false)
    expect(settingsApi.save).not.toHaveBeenCalled()
  })

  it("o'chirish (yoqilgan holatdan) alohida yoqish tasdig'ini talab qilmaydi", async () => {
    override = { purgeEnabled: true }
    const w = await mountTab('superadmin')
    await toSchoolScope(w)
    await tid(w, 'leads-switch-purgeEnabled').find('button').trigger('click')
    await clickSave(w)
    // faqat umumiy tasdiq
    expect(useConfirm().state.options.title).not.toBe('Avtomatik tozalashni yoqish')
    useConfirm().settle(true)
    await flushPromises()
    expect(settingsApi.save).toHaveBeenCalled()
    expect(api.purgePreview).not.toHaveBeenCalledTimes(0) // preview komponenti yuklangan
  })
})
