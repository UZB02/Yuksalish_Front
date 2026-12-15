import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import { __resetBodyLock } from '@/composables/useBodyLock'
import LeadPurgeModal from './LeadPurgeModal.vue'

const api = vi.hoisted(() => ({ purge: vi.fn() }))
vi.mock('@/api/leads.api', async (orig) => ({
  ...(await orig<typeof import('@/api/leads.api')>()),
  leadsApi: { purge: (...a: unknown[]) => api.purge(...a) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const lead = (stage = 'lost') => ({ id: 'l1', childFullName: "Nilufar Sa'idova", stage }) as never

function mountModal(stage = 'lost') {
  return mount(LeadPurgeModal, {
    props: { open: true, lead: lead(stage) },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
}
const submit = () => document.body.querySelector<HTMLButtonElement>('[data-testid="purge-submit"]')!
const nameInput = () => document.body.querySelector<HTMLInputElement>('[data-testid="purge-name"]')!
async function type(v: string) {
  const el = nameInput()
  el.value = v
  el.dispatchEvent(new Event('input'))
  await flushPromises()
}

beforeEach(() => api.purge.mockReset())
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
})

describe('LeadPurgeModal', () => {
  it("nima o'chishi va nima qolishi ro'yxati; tugma ism mos kelmaguncha o'chiq", async () => {
    const w = mountModal()
    await flushPromises()
    expect(document.body.querySelector('[data-testid="purge-removed"]')!.textContent).toContain(
      'Telefon raqamlari',
    )
    expect(document.body.querySelector('[data-testid="purge-kept"]')!.textContent).toContain(
      'Sanalar',
    )
    expect(submit().disabled).toBe(true)
    await type('Nilufar')
    expect(submit().disabled).toBe(true)
    await type('  nilufar   sa’idova ') // registr, bo'shliq va apostrof turi farqi hisobga olinmaydi
    expect(submit().disabled).toBe(false)
    expect(api.purge).not.toHaveBeenCalled()
    w.unmount()
  })

  it('ochiq lid: "avval rad etiladi" ogohlantirishi; yopiq lidda yo`q', async () => {
    const open = mountModal('contacted')
    await flushPromises()
    expect(document.body.querySelector('[data-testid="purge-open-warning"]')).not.toBeNull()
    open.unmount()
    document.body.innerHTML = ''
    const closed = mountModal('lost')
    await flushPromises()
    expect(document.body.querySelector('[data-testid="purge-open-warning"]')).toBeNull()
    closed.unmount()
  })

  it("muvaffaqiyat: ism bilan API chaqiriladi va 'done' lid bilan chiqadi", async () => {
    const updated = { id: 'l1', piiPurgedAt: '2026-12-15T00:00:00Z' }
    api.purge.mockResolvedValue(updated as never)
    const w = mountModal()
    await flushPromises()
    await type("Nilufar Sa'idova")
    submit().click()
    await flushPromises()
    expect(api.purge).toHaveBeenCalledWith('l1', "Nilufar Sa'idova")
    expect(w.emitted('done')![0]).toEqual([updated])
    w.unmount()
  })

  it("400 (ism mos kelmadi): server xabari ko'rsatiladi, oyna yopilmaydi", async () => {
    api.purge.mockRejectedValueOnce(
      new ApiError('VALIDATION_ERROR', 'Bola ismi mos kelmadi', 400, [
        { path: 'confirmName', message: 'Tasdiqlash uchun bola ismini aynan yozing' },
      ]),
    )
    const w = mountModal()
    await flushPromises()
    await type("Nilufar Sa'idova")
    submit().click()
    await flushPromises()
    expect(document.body.querySelector('[data-testid="purge-error"]')!.textContent).toContain(
      'bola ismini aynan yozing',
    )
    expect(w.emitted('done')).toBeUndefined()
    w.unmount()
  })

  it("409 (allaqachon tozalangan): tushunarli o'zbekcha xabar", async () => {
    api.purge.mockRejectedValueOnce(new ApiError('CONFLICT', "Ma'lumot tozalangan", 409))
    const w = mountModal()
    await flushPromises()
    await type("Nilufar Sa'idova")
    submit().click()
    await flushPromises()
    expect(document.body.querySelector('[data-testid="purge-error"]')!.textContent).toContain(
      "bu amalni bajarib bo'lmaydi",
    )
    w.unmount()
  })
})
