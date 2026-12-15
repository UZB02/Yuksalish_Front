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
import { visibleSettingsTabs } from '@/utils/settingsTabs'
import LeadsSettingsTab from './LeadsSettingsTab.vue'

vi.mock('@/api/settings.api', () => ({ settingsApi: { get: vi.fn(), save: vi.fn() } }))
enableAutoUnmount(afterEach)
const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const GLOBAL = {
  ...DEFAULT_LEADS_FORM,
  enabled: true,
  lostReasons: ['Narx qimmat', 'Uzoq'],
  documents: [{ key: 'birth_certificate', title: "Tug'ilganlik guvohnomasi", required: true }],
  interviewCriteria: [{ key: 'speech', title: 'Nutq' }],
  messageTemplates: [
    { key: 'test_day', title: 'Test kuni', text: 'Salom, {ota_ona}! {bola}: {sana}' },
  ],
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
})

function asRole(role: 'superadmin' | 'school_admin') {
  useAuthStore().user = { id: 'u', role, permissions: ['leads.manage'], schoolId: 's1' } as never
}
async function mountTab(role: 'superadmin' | 'school_admin' = 'superadmin') {
  asRole(role)
  const w = mount(LeadsSettingsTab, { global: { plugins: [i18n] }, attachTo: document.body })
  await flushPromises()
  return w
}
type W = Awaited<ReturnType<typeof mountTab>>
const confirmYes = async () => {
  await flushPromises()
  useConfirm().settle(true)
  await flushPromises()
}
const list = (w: W, kind: string) => w.get(`[data-testid="leads-list-${kind}"]`)
async function addTo(w: W, kind: string, title: string, required = false) {
  const l = list(w, kind)
  await l.get('[data-testid="add-title"]').setValue(title)
  if (required) await l.get('[data-testid="add-required"]').setValue(true)
  await l.get('[data-testid="add-btn"]').trigger('click')
}
const save = async (w: W) => {
  await w.get('[data-testid="settings-save"]').trigger('click')
  await confirmYes()
}

describe('Lidlar sozlamalari: ruxsatlar va tab', () => {
  it('tab: superadmin va leads.manage ko`radi, ruxsatsiz ko`rmaydi', () => {
    expect(visibleSettingsTabs(true, () => false)).toContain('leads')
    expect(visibleSettingsTabs(false, (p) => p === 'leads.manage', true)).toContain('leads')
    expect(visibleSettingsTabs(false, (p) => p === 'leads.view')).not.toContain('leads')
  })

  it("'enabled' kaliti faqat superadminda; maktab adminida yo'q va modul o'chiq izohi", async () => {
    const sa = await mountTab('superadmin')
    expect(sa.find('[data-testid="leads-switch-enabled"]').exists()).toBe(true)
    const off = vi.mocked(settingsApi.get)
    off.mockImplementation(
      async () =>
        ({
          effective: { ...GLOBAL, enabled: false },
          global: { ...GLOBAL, enabled: false },
          override: null,
        }) as never,
    )
    const own = await mountTab('school_admin')
    expect(own.find('[data-testid="leads-switch-enabled"]').exists()).toBe(false)
    expect(own.text()).not.toContain('Lidlar moduli yoqilgan')
    expect(own.find('[data-testid="leads-disabled-note"]').exists()).toBe(true)
  })

  it("6 ta bo'lim ko'rinadi", async () => {
    const w = await mountTab()
    for (const id of [
      'general',
      'lostReasons',
      'documents',
      'interviewCriteria',
      'reminders',
      'messageTemplates',
    ])
      expect(w.find(`[data-testid="leads-section-${id}"]`).exists()).toBe(true)
  })
})

describe('Lidlar sozlamalari: massivlar va saqlash', () => {
  it("sabab qo'shish: butun massiv (eskilari bilan) global qamrovda yuboriladi", async () => {
    const w = await mountTab()
    await addTo(w, 'reasons', 'Kutmadi')
    await save(w)
    expect(settingsApi.save).toHaveBeenCalledTimes(1)
    const [kind, payload] = vi.mocked(settingsApi.save).mock.calls[0]!
    expect(kind).toBe('leads')
    expect(payload).toMatchObject({
      scope: 'global',
      values: { lostReasons: ['Narx qimmat', 'Uzoq', 'Kutmadi'], enabled: true },
    })
    // boshqa massivlar ham to'liq
    expect((payload as { values: { documents: unknown[] } }).values.documents).toEqual(
      GLOBAL.documents,
    )
  })

  it("sabab o'chirish va tartib: yuqoriga ko'chirish", async () => {
    const w = await mountTab()
    const l = list(w, 'reasons')
    await l.findAll('[data-testid="item-up"]')[1]!.trigger('click')
    await l.findAll('[data-testid="item-remove"]')[1]!.trigger('click')
    await save(w)
    expect(vi.mocked(settingsApi.save).mock.calls[0]![1]).toMatchObject({
      values: { lostReasons: ['Uzoq'] },
    })
  })

  it('hujjat: yangi element kaliti nomdan yasaladi, majburiy belgisi bilan', async () => {
    const w = await mountTab()
    await addTo(w, 'documents', 'Oldingi maktab tabeli', true)
    await save(w)
    const docs = (
      vi.mocked(settingsApi.save).mock.calls[0]![1] as { values: { documents: unknown[] } }
    ).values.documents
    expect(docs).toEqual([
      ...GLOBAL.documents,
      { key: 'oldingi_maktab_tabeli', title: 'Oldingi maktab tabeli', required: true },
    ])
  })

  it("yangi element nomi o'zgarsa kalit qayta yasaladi; mavjud elementda kalit o'zgarmaydi", async () => {
    const w = await mountTab()
    await addTo(w, 'criteria', 'Mantiq')
    const titles = list(w, 'criteria').findAll('[data-testid="item-title"]')
    await titles[0]!.setValue('Nutq madaniyati') // mavjud: kalit 'speech' qoladi
    await titles[1]!.setValue('Mantiqiy fikr') // yangi: kalit qayta yasaladi
    await save(w)
    const c = (
      vi.mocked(settingsApi.save).mock.calls[0]![1] as { values: { interviewCriteria: unknown[] } }
    ).values.interviewCriteria
    expect(c).toEqual([
      { key: 'speech', title: 'Nutq madaniyati' },
      { key: 'mantiqiy_fikr', title: 'Mantiqiy fikr' },
    ])
  })

  it("takroriy nomdan kalit _2 bo'ladi", async () => {
    const w = await mountTab()
    await addTo(w, 'criteria', 'Nutq')
    await addTo(w, 'criteria', 'Nutq')
    await save(w)
    const c = (
      vi.mocked(settingsApi.save).mock.calls[0]![1] as {
        values: { interviewCriteria: { key: string }[] }
      }
    ).values.interviewCriteria
    expect(c.map((x) => x.key)).toEqual(['speech', 'nutq', 'nutq_2'])
  })

  it("saqlangach kalit qulflanadi: yangi element nomi o'zgarsa ham kalit qoladi", async () => {
    // server saqlangach yangi elementni javobda qaytaradi
    const saved = {
      ...GLOBAL,
      interviewCriteria: [...GLOBAL.interviewCriteria, { key: 'logika', title: 'Logika' }],
    }
    const w = await mountTab()
    await addTo(w, 'criteria', 'Logika')
    vi.mocked(settingsApi.save).mockResolvedValue({ global: saved, override: null } as never)
    await save(w)
    await list(w, 'criteria').findAll('[data-testid="item-title"]')[1]!.setValue('Mantiq')
    await save(w)
    const c = (
      vi.mocked(settingsApi.save).mock.calls[1]![1] as { values: { interviewCriteria: unknown[] } }
    ).values.interviewCriteria
    expect(c[1]).toEqual({ key: 'logika', title: 'Mantiq' })
  })

  it("validatsiya: barcha sabab o'chirilsa xabar chiqadi, saqlash tugmasi o'chadi", async () => {
    const w = await mountTab()
    const l = list(w, 'reasons')
    await l.findAll('[data-testid="item-remove"]')[0]!.trigger('click')
    await l.findAll('[data-testid="item-remove"]')[0]!.trigger('click')
    expect(w.text()).toContain('Kamida bitta sabab')
    expect(w.get('[data-testid="settings-save"]').attributes('disabled')).toBeDefined()
    await w.get('[data-testid="settings-save"]').trigger('click')
    await flushPromises()
    expect(settingsApi.save).not.toHaveBeenCalled()
  })

  it('raqam chegarasi: saqlash bloklanadi', async () => {
    const w = await mountTab()
    await w.get('[data-testid="leads-retention"]').setValue('0')
    expect(w.text()).toContain('1 dan 3650 gacha butun son')
    expect(w.get('[data-testid="settings-save"]').attributes('disabled')).toBeDefined()
  })

  it("vaqt, ko'rinish va kalitlar yuboriladi", async () => {
    const w = await mountTab()
    await w.get('[data-testid="leads-time-digestTime"]').setValue('09:15')
    await w.get('[data-testid="leads-switch-slaAlert"] button').trigger('click')
    await save(w)
    expect(vi.mocked(settingsApi.save).mock.calls[0]![1]).toMatchObject({
      values: { digestTime: '09:15', slaAlert: false },
    })
  })
})

describe('Lidlar sozlamalari: xabar shablonlari', () => {
  it("chip bosilsa o'zgaruvchi kursor o'rniga qo'shiladi va ko'rinish yangilanadi", async () => {
    const w = await mountTab()
    const ta = w.get('[data-testid="template-text"]')
    const el = ta.element as HTMLTextAreaElement
    el.setSelectionRange(5, 5)
    await w.get('[data-testid="var-vaqt"]').trigger('click')
    expect(el.value).toBe('Salom{vaqt}, {ota_ona}! {bola}: {sana}')
    expect(w.get('[data-testid="template-preview"]').text()).toContain('10:00')
    expect(w.get('[data-testid="template-preview"]').text()).not.toContain('{ota_ona}')
  })

  it("yangi shablon: kalit nomdan; saqlashda butun massiv ketadi; noma'lum o'zgaruvchi bloklaydi", async () => {
    const w = await mountTab()
    await w.get('[data-testid="template-add-title"]').setValue('Shartnoma eslatmasi')
    await w.get('[data-testid="template-add"]').trigger('click')
    const texts = w.findAll('[data-testid="template-text"]')
    await texts[1]!.setValue('Salom {yosh}')
    expect(w.text()).toContain('{yosh}')
    expect(w.get('[data-testid="settings-save"]').attributes('disabled')).toBeDefined()
    await texts[1]!.setValue('Salom {ota_ona}, {sana} kuni')
    await save(w)
    const m = (
      vi.mocked(settingsApi.save).mock.calls[0]![1] as { values: { messageTemplates: unknown[] } }
    ).values.messageTemplates
    expect(m).toEqual([
      GLOBAL.messageTemplates[0],
      {
        key: 'shartnoma_eslatmasi',
        title: 'Shartnoma eslatmasi',
        text: 'Salom {ota_ona}, {sana} kuni',
      },
    ])
  })
})

describe('Lidlar sozlamalari: maktab admini (o`z maktabi)', () => {
  it("faqat o'zgartirilgan kalit override sifatida, enabled siz, schoolId siz yuboriladi", async () => {
    const w = await mountTab('school_admin')
    const row = w.get('[data-testid="leads-section-lostReasons"] [data-testid="row-override"]')
    await row.trigger('click')
    await addTo(w, 'reasons', 'Kutmadi')
    await save(w)
    expect(settingsApi.save).toHaveBeenCalledWith('leads', {
      scope: 'school',
      values: { lostReasons: ['Narx qimmat', 'Uzoq', 'Kutmadi'] },
    })
  })
})
