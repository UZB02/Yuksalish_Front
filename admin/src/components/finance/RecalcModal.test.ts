import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import type { RecalcPreview } from '@/api/finance.api'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import RecalcModal from './RecalcModal.vue'

const preview = vi.fn()
const confirm = vi.fn()

vi.mock('@/api/finance.api', () => ({
  financeApi: {
    recalcPreview: (...a: unknown[]) => preview(...a),
    recalcConfirm: (...a: unknown[]) => confirm(...a),
  },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const P: RecalcPreview = {
  rows: [
    { period: '2026-10', currentNet: 1_650_000, newNet: 1_320_000, delta: -330_000 },
    { period: '2026-11', currentNet: 1_650_000, newNet: 1_320_000, delta: -330_000 },
    { period: '2026-09', currentNet: 1_500_000, newNet: 1_500_000, delta: 0 },
  ],
  months: 2,
  total: -660_000,
  absTotal: 660_000,
  threshold: 500_000,
  requiresSuperadmin: false,
}

let wrapper: VueWrapper | null = null
async function mountModal(
  opts: { role?: Role; permissions?: string[]; pending?: boolean; open?: boolean } = {},
) {
  const { role = 'school_admin', permissions = ['finance.view', 'finance.approve'] } = opts
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('t', {
    id: 'u1',
    role,
    schoolId: 's1',
    permissions,
  } as unknown as User)
  wrapper = mount(RecalcModal, {
    props: {
      open: opts.open ?? true,
      contractId: 'c1',
      contractNumber: 'SH-1',
      pending: opts.pending,
    },
    global: { plugins: [pinia, i18n] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const flat = (id: string) => q(id)!.textContent!.replace(/\s/g, '')
const rowsText = () =>
  Array.from(document.body.querySelectorAll('[data-testid="recalc-row"]')).map((r) =>
    r.textContent?.replace(/\s+/g, ' ').trim(),
  )
const confirmBtn = () => q('recalc-confirm') as HTMLButtonElement

beforeEach(() => {
  preview.mockReset()
  confirm.mockReset()
  preview.mockResolvedValue(P)
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('Qayta hisob oynasi', () => {
  it('faqat farqi bor oylar ko`rinadi; "o`zgarmaydiganlar" tugmasi qolganini ochadi', async () => {
    await mountModal()
    expect(rowsText()).toHaveLength(2)
    expect(q('recalc-months')!.textContent!.trim()).toBe('2')
    expect(flat('recalc-total')).toBe('−660000')
    expect(flat('recalc-abs')).toBe('660000/500000')
    const box = document.body.querySelector<HTMLInputElement>('input[type="checkbox"]')!
    box.checked = true
    box.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(rowsText()).toHaveLength(3)
  })

  it('tasdiqlash: expectedTotal = preview.total, kalit yuboriladi, done chiqadi', async () => {
    confirm.mockResolvedValue({ applied: true, idempotent: false, total: -660_000, entries: 2 })
    const w = await mountModal()
    confirmBtn().click()
    await flushPromises()
    expect(confirm).toHaveBeenCalledTimes(1)
    const [id, body] = confirm.mock.calls[0]!
    expect(id).toBe('c1')
    expect(body.expectedTotal).toBe(-660_000)
    expect(body.idempotencyKey).toMatch(/^[A-Za-z0-9_.-]{8,100}$/)
    expect(w.emitted('done')).toHaveLength(1)
    expect(w.emitted('close')).toHaveLength(1)
  })

  it('Σ|farq| chegaradan katta bo`lsa superadmin bo`lmaganda tasdiqlash o`chiq va sabab ko`rinadi', async () => {
    preview.mockResolvedValue({ ...P, requiresSuperadmin: true })
    await mountModal()
    expect(confirmBtn().disabled).toBe(true)
    expect(q('recalc-locked')!.textContent).toContain('Faqat superadmin')
    confirmBtn().click()
    await flushPromises()
    expect(confirm).not.toHaveBeenCalled()
  })

  it('superadmin uchun shu holatda tasdiqlash yoqiq', async () => {
    preview.mockResolvedValue({ ...P, requiresSuperadmin: true })
    await mountModal({ role: 'superadmin', permissions: [] })
    expect(confirmBtn().disabled).toBe(false)
    expect(q('recalc-locked')).toBeNull()
  })

  it('xatodan keyin qayta bosish O`SHA kalit bilan ketadi (ikki marta yozilmaydi)', async () => {
    confirm.mockRejectedValueOnce(new ApiError('NETWORK', 'Network Error', 0))
    confirm.mockResolvedValueOnce({ applied: true, idempotent: true, total: -660_000, entries: 2 })
    await mountModal()
    confirmBtn().click()
    await flushPromises()
    expect(q('recalc-error')).not.toBeNull()
    confirmBtn().click()
    await flushPromises()
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(confirm.mock.calls[1]![1].idempotencyKey).toBe(confirm.mock.calls[0]![1].idempotencyKey)
  })

  it('409: yangi preview avtomatik yuklanadi, xabar chiqadi, yangi jami bilan tasdiqlanadi', async () => {
    confirm.mockRejectedValueOnce(new ApiError('CONFLICT', 'Natija o`zgargan', 409))
    confirm.mockResolvedValueOnce({ applied: true, idempotent: false, total: -700_000, entries: 2 })
    await mountModal()
    preview.mockResolvedValue({ ...P, total: -700_000, absTotal: 700_000 })
    confirmBtn().click()
    await flushPromises()
    expect(preview).toHaveBeenCalledTimes(2)
    expect(q('recalc-notice')).not.toBeNull()
    expect(flat('recalc-total')).toBe('−700000')
    confirmBtn().click()
    await flushPromises()
    expect(confirm.mock.calls[1]![1].expectedTotal).toBe(-700_000)
  })

  it('farq yo`q + belgi bor: "belgini olib tashlash" (expectedTotal 0); belgisiz — o`chiq', async () => {
    preview.mockResolvedValue({ ...P, rows: [], months: 0, total: 0, absTotal: 0 })
    confirm.mockResolvedValue({ applied: true, idempotent: false, total: 0, entries: 0 })
    await mountModal({ pending: true })
    expect(confirmBtn().textContent).toContain('belgini olib tashlash')
    expect(confirmBtn().disabled).toBe(false)
    confirmBtn().click()
    await flushPromises()
    expect(confirm.mock.calls[0]![1].expectedTotal).toBe(0)
    wrapper!.unmount()
    document.body.innerHTML = ''
    await mountModal({ pending: false })
    expect(confirmBtn().disabled).toBe(true)
  })

  it('modal qayta ochilganda yangi kalit olinadi', async () => {
    confirm.mockRejectedValue(new ApiError('NETWORK', 'Network Error', 0))
    const w = await mountModal()
    confirmBtn().click()
    await flushPromises()
    const first = confirm.mock.calls[0]![1].idempotencyKey
    await w.setProps({ open: false })
    await w.setProps({ open: true })
    await flushPromises()
    confirmBtn().click()
    await flushPromises()
    expect(confirm.mock.calls[1]![1].idempotencyKey).not.toBe(first)
  })
})
