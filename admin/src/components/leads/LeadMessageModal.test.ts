import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { __resetBodyLock } from '@/composables/useBodyLock'
import LeadMessageModal from './LeadMessageModal.vue'

const api = vi.hoisted(() => ({ messagePreview: vi.fn(), messageSent: vi.fn() }))
vi.mock('@/api/leads.api', async (orig) => ({
  ...(await orig<typeof import('@/api/leads.api')>()),
  leadsApi: api,
}))
const copyText = vi.hoisted(() => vi.fn())
vi.mock('@/utils/publicUrl', async (orig) => ({
  ...(await orig<typeof import('@/utils/publicUrl')>()),
  copyText,
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }))
vi.mock('@/composables/useToast', () => ({ useToast: () => toast }))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const templates = [
  { key: 'test_day', title: 'Test kuni' },
  { key: 'trial', title: 'Sinov darsi' },
]
const preview = (over = {}) => ({
  template: { key: 'test_day', title: 'Test kuni' },
  text: 'Salom, Karima! Test: 12-yanvar',
  missing: [] as string[],
  telegramUrl: 'https://t.me/+998901234567' as string | null,
  variables: {},
  ...over,
})
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const mountModal = async (props: Record<string, unknown> = {}) => {
  const w = mount(LeadMessageModal, {
    props: { open: true, leadId: 'L1', leadName: 'Vali', templates, ...props },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  await flushPromises()
  return w
}

beforeEach(() => {
  vi.clearAllMocks()
  api.messagePreview.mockResolvedValue(preview())
  api.messageSent.mockResolvedValue({ id: 'a1' })
  copyText.mockResolvedValue(true)
})
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
  vi.unstubAllGlobals()
})

describe('LeadMessageModal', () => {
  it("ochilganda birinchi shablon ko'rinishi yuklanadi, matn tahrirlanadigan maydonda", async () => {
    const w = await mountModal()
    expect(api.messagePreview).toHaveBeenCalledWith('L1', 'test_day')
    expect((q('message-text') as HTMLTextAreaElement).value).toBe('Salom, Karima! Test: 12-yanvar')
    expect(q('message-missing')).toBeNull()
    w.unmount()
  })

  it("shablon almashtirilsa yangi ko'rinish so'raladi", async () => {
    const w = await mountModal()
    api.messagePreview.mockResolvedValue(
      preview({ template: { key: 'trial', title: 'Sinov darsi' }, text: 'Sinov matni' }),
    )
    const sel = q('message-template') as HTMLSelectElement
    sel.value = 'trial'
    sel.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(api.messagePreview).toHaveBeenLastCalledWith('L1', 'trial')
    expect((q('message-text') as HTMLTextAreaElement).value).toBe('Sinov matni')
    w.unmount()
  })

  it("missing bo'lsa ogohlantirish o'zgaruvchi nomlari bilan chiqadi", async () => {
    api.messagePreview.mockResolvedValue(preview({ missing: ['sana', 'vaqt'] }))
    const w = await mountModal()
    expect(q('message-missing')!.textContent).toContain('{sana}, {vaqt}')
    w.unmount()
  })

  it("Nusxalash: tahrirlangan matn nusxalanadi, message-sent(copy) yuboriladi, 'sent' chiqadi", async () => {
    const w = await mountModal()
    const ta = q('message-text') as HTMLTextAreaElement
    ta.value = 'Tahrirlangan matn'
    ta.dispatchEvent(new Event('input'))
    await flushPromises()
    q('message-copy')!.click()
    await flushPromises()
    expect(copyText).toHaveBeenCalledWith('Tahrirlangan matn')
    expect(api.messageSent).toHaveBeenCalledWith('L1', { template: 'test_day', channel: 'copy' })
    expect(toast.success).toHaveBeenCalled()
    expect(w.emitted('sent')).toHaveLength(1)
    w.unmount()
  })

  it("nusxalab bo'lmasa xato ko'rsatiladi va faoliyatga yozilmaydi", async () => {
    copyText.mockResolvedValue(false)
    const w = await mountModal()
    q('message-copy')!.click()
    await flushPromises()
    expect(toast.error).toHaveBeenCalled()
    expect(api.messageSent).not.toHaveBeenCalled()
    expect(w.emitted('sent')).toBeUndefined()
    w.unmount()
  })

  it('Telegramda ochish: yangi oynada telegramUrl, message-sent(telegram)', async () => {
    const open = vi.fn()
    vi.stubGlobal('open', open)
    const w = await mountModal()
    q('message-telegram')!.click()
    await flushPromises()
    expect(open).toHaveBeenCalledWith('https://t.me/+998901234567', '_blank', 'noopener,noreferrer')
    expect(api.messageSent).toHaveBeenCalledWith('L1', {
      template: 'test_day',
      channel: 'telegram',
    })
    expect(w.emitted('sent')).toHaveLength(1)
    w.unmount()
  })

  it("telegramUrl yo'q bo'lsa tugma o'chiq va izoh bor", async () => {
    api.messagePreview.mockResolvedValue(preview({ telegramUrl: null }))
    const w = await mountModal()
    expect(q('message-telegram')!.hasAttribute('disabled')).toBe(true)
    expect(q('message-no-telegram')).not.toBeNull()
    w.unmount()
  })

  it("shablon yo'q: izoh chiqadi, so'rov yuborilmaydi, tugmalar o'chiq", async () => {
    const w = await mountModal({ templates: [] })
    expect(q('message-no-templates')).not.toBeNull()
    expect(api.messagePreview).not.toHaveBeenCalled()
    expect(q('message-copy')!.hasAttribute('disabled')).toBe(true)
    w.unmount()
  })
})
