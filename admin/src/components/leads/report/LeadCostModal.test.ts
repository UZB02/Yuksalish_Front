import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { __resetBodyLock } from '@/composables/useBodyLock'
import LeadCostModal from './LeadCostModal.vue'

const costs = vi.hoisted(() => vi.fn())
const saveCost = vi.hoisted(() => vi.fn())
const removeCost = vi.hoisted(() => vi.fn())
const confirm = vi.hoisted(() => vi.fn())
vi.mock('@/api/leadReports.api', () => ({
  leadReportsApi: {
    costs: (...a: unknown[]) => costs(...a),
    saveCost: (...a: unknown[]) => saveCost(...a),
    removeCost: (...a: unknown[]) => removeCost(...a),
  },
}))
vi.mock('@/composables/useConfirm', () => ({ useConfirm: () => ({ confirm }) }))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const item = { id: 'c1', source: 'instagram', period: '2026-11', amount: 9_000_000, note: 'Target' }

let w: VueWrapper
async function open() {
  w = mount(LeadCostModal, {
    props: { open: true },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  await flushPromises()
}
const q = (sel: string) => document.body.querySelector(sel) as HTMLElement | null
async function type(text: string) {
  const input = q(
    '[data-testid="cost-amount"] input, input[inputmode="numeric"]',
  ) as HTMLInputElement
  input.value = text
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await flushPromises()
}
async function submit() {
  q('[data-testid="cost-save"]')!.click()
  await flushPromises()
}

beforeEach(() => {
  costs.mockReset()
  costs.mockResolvedValue([item])
  saveCost.mockReset()
  saveCost.mockResolvedValue(item)
  removeCost.mockReset()
  removeCost.mockResolvedValue({ deleted: true })
  confirm.mockReset()
  confirm.mockResolvedValue(true)
})
afterEach(() => {
  w?.unmount()
  document.body.innerHTML = ''
  __resetBodyLock()
})

describe('LeadCostModal', () => {
  it('ochilganda mavjud yozuvlar ro`yxati yuklanadi', async () => {
    await open()
    expect(costs).toHaveBeenCalledTimes(1)
    expect(document.body.textContent).toContain('Instagram')
    expect(document.body.textContent?.replace(/\u00a0/g, ' ')).toContain('9 000 000')
  })

  it('bo`sh yozuvlar: izoh matni', async () => {
    costs.mockResolvedValue([])
    await open()
    expect(q('[data-testid="cost-empty"]')).not.toBeNull()
  })

  it('summa kiritilmagan: so`rov ketmaydi, xato ko`rinadi', async () => {
    await open()
    await submit()
    expect(saveCost).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('butun so')
  })

  it('katta summa rad etiladi; kasr/manfiy kiritilmaydi', async () => {
    await open()
    await type('1000000001')
    await submit()
    expect(saveCost).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('oshmasin')
  })

  it('to`g`ri summa: upsert so`rovi, "changed" yuboriladi, forma tozalanadi', async () => {
    await open()
    await type('9000000')
    const note = q('[data-testid="cost-note"]') as HTMLInputElement
    note.value = '  Target  '
    note.dispatchEvent(new Event('input', { bubbles: true }))
    await submit()
    expect(saveCost).toHaveBeenCalledTimes(1)
    const body = saveCost.mock.calls[0]![0]
    expect(body).toMatchObject({ source: 'instagram', amount: 9_000_000, note: 'Target' })
    expect(body.period).toMatch(/^\d{4}-\d{2}$/)
    expect(w.emitted('changed')).toHaveLength(1)
    expect(costs).toHaveBeenCalledTimes(2)
  })

  it('yozuvni bosish formani to`ldiradi (shu manba+oy almashtiriladi)', async () => {
    await open()
    ;(document.body.querySelector('[data-testid="cost-item"] button') as HTMLElement).click()
    await flushPromises()
    await submit()
    expect(saveCost).toHaveBeenCalledWith({
      source: 'instagram',
      period: '2026-11',
      amount: 9_000_000,
      note: 'Target',
    })
  })

  it('o`chirish: tasdiq so`raladi, so`ng DELETE; rad etilsa hech narsa bo`lmaydi', async () => {
    await open()
    confirm.mockResolvedValueOnce(false)
    q('[data-testid="cost-delete"]')!.click()
    await flushPromises()
    expect(removeCost).not.toHaveBeenCalled()
    q('[data-testid="cost-delete"]')!.click()
    await flushPromises()
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(removeCost).toHaveBeenCalledWith('c1')
    expect(w.emitted('changed')).toHaveLength(1)
  })
})
