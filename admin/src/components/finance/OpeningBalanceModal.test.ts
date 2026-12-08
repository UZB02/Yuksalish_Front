import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import type { LedgerRow } from '@/api/finance.api'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import OpeningBalanceModal from './OpeningBalanceModal.vue'

const createOpening = vi.fn()
const reverseOpening = vi.fn()
const balanceFn = vi.fn()

vi.mock('@/api/finance.api', () => ({
  financeApi: {
    createOpening: (...a: unknown[]) => createOpening(...a),
    reverseOpening: (...a: unknown[]) => reverseOpening(...a),
    balance: (...a: unknown[]) => balanceFn(...a),
  },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const row = (over: Partial<LedgerRow>): LedgerRow =>
  ({
    id: 'e1',
    studentId: 'st1',
    contractId: null,
    type: 'opening_balance',
    amount: 800_000,
    period: null,
    method: null,
    receiptNo: null,
    idempotencyKey: null,
    reversesId: null,
    reversedById: null,
    reversed: false,
    note: 'eski qarz',
    createdBy: 'u1',
    actorType: 'user',
    actorRole: 'school_admin',
    businessDate: '2026-12-01',
    createdAt: '2026-12-01T08:00:00Z',
    balanceAfter: 800_000,
    createdByName: null,
    ...over,
  }) as LedgerRow

let wrapper: VueWrapper | null = null
async function mountModal(role: Role = 'school_admin', balance = 500_000) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('t', {
    id: 'u1',
    role,
    schoolId: 's1',
    permissions: ['finance.approve'],
  } as unknown as User)
  wrapper = mount(OpeningBalanceModal, {
    props: { open: true, studentId: 'st1', studentName: 'Karimov Jasur', balance },
    global: { plugins: [pinia, i18n] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const btn = (id: string) => q(id) as HTMLButtonElement
const digits = (id: string) => (q(id)?.textContent ?? '').replace(/\D/g, '')
async function setInput(id: string, v: string) {
  const el = (id === 'money-input' ? q(id) : q(id)) as HTMLInputElement | HTMLTextAreaElement
  el.value = v
  el.dispatchEvent(new Event('input'))
  await flushPromises()
}
async function click(id: string) {
  btn(id).click()
  await flushPromises()
}

beforeEach(() => {
  for (const m of [createOpening, reverseOpening, balanceFn]) m.mockReset()
  balanceFn.mockResolvedValue({ balance: 500_000, activeOpening: null })
  createOpening.mockResolvedValue({ id: 'new', balance: 0 })
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('Boshlang`ich qoldiq oynasi: kiritish', () => {
  it('qarz: natija qoldiq = hozirgi + summa; avans: hozirgi - summa', async () => {
    await mountModal('school_admin', 500_000)
    expect(q('opening-active')).toBeNull()
    expect(digits('opening-current')).toBe('500000')
    await setInput('money-input', '200000')
    expect(digits('opening-after')).toBe('700000')
    expect(q('opening-after')!.textContent).toContain('qarz')
    await click('opening-kind-advance')
    // 500 000 - 200 000 = 300 000 qarz; 800 000 avans bo'lsa ishora o'zgaradi
    expect(digits('opening-after')).toBe('300000')
    await setInput('money-input', '800000')
    expect(digits('opening-after')).toBe('300000')
    expect(q('opening-after')!.textContent).toContain('avans')
  })

  it('qarz va avans to`g`ri turi bilan, bitta kalit bilan, ikki marta bosilsa bir marta yuboriladi', async () => {
    await mountModal()
    expect(btn('opening-submit').disabled).toBe(true)
    await setInput('money-input', '1000000')
    await setInput('opening-note', '  2025 yil qarzi  ')
    expect(btn('opening-submit').disabled).toBe(false)
    btn('opening-submit').click()
    btn('opening-submit').click()
    await flushPromises()
    expect(createOpening).toHaveBeenCalledTimes(1)
    const [id, body] = createOpening.mock.calls[0]!
    expect(id).toBe('st1')
    expect(body).toMatchObject({ kind: 'debt', amount: 1_000_000, note: '2025 yil qarzi' })
    expect(typeof body.idempotencyKey).toBe('string')
    expect(wrapper!.emitted('done')![0]).toEqual(['create'])
    expect(wrapper!.emitted('close')).toBeTruthy()
  })

  it('avans turi: kind=advance, izohsiz bo`lsa note yuborilmaydi', async () => {
    await mountModal()
    await click('opening-kind-advance')
    await setInput('money-input', '300000')
    await click('opening-submit')
    expect(createOpening.mock.calls[0]![1]).toMatchObject({ kind: 'advance', amount: 300_000 })
    expect('note' in createOpening.mock.calls[0]![1]).toBe(false)
  })

  it('xatodan keyin qayta yuborish o`sha kalit bilan; summa o`zgarsa yangi kalit', async () => {
    createOpening.mockRejectedValueOnce(new ApiError('NETWORK', 'Network Error', 0))
    await mountModal()
    await setInput('money-input', '300000')
    await click('opening-submit')
    expect(q('opening-error')).not.toBeNull()
    await click('opening-submit')
    expect(createOpening).toHaveBeenCalledTimes(2)
    expect(createOpening.mock.calls[1]![1].idempotencyKey).toBe(
      createOpening.mock.calls[0]![1].idempotencyKey,
    )
  })

  it('chegaradan katta summa: oddiy admin ogohlantiriladi, superadmin yo`q', async () => {
    await mountModal('school_admin')
    await setInput('money-input', '1500000')
    expect(q('opening-over')).not.toBeNull()
    wrapper!.unmount()
    document.body.innerHTML = ''
    await mountModal('superadmin')
    await setInput('money-input', '1500000')
    expect(q('opening-over')).toBeNull()
  })

  it('403 server xabari aynan ko`rsatiladi', async () => {
    createOpening.mockRejectedValue(
      new ApiError(
        'FORBIDDEN',
        'Chegaradan katta boshlang`ich qoldiq faqat superadmin tomonidan',
        403,
      ),
    )
    await mountModal()
    await setInput('money-input', '1500000')
    await click('opening-submit')
    expect(q('opening-error')!.textContent).toContain('faqat superadmin')
    expect(wrapper!.emitted('close')).toBeFalsy()
  })

  it('409 (faol qoldiq bor): xabar ko`rsatiladi va balance qayta o`qilib faol yozuv chiqadi', async () => {
    createOpening.mockRejectedValue(new ApiError('CONFLICT', "Faol boshlang'ich qoldiq bor", 409))
    await mountModal()
    balanceFn.mockResolvedValue({ balance: 500_000, activeOpening: row({}) })
    await setInput('money-input', '300000')
    await click('opening-submit')
    expect(q('opening-error')!.textContent).toContain('Faol')
    expect(q('opening-active')).not.toBeNull()
    expect(q('opening-submit')).toBeNull()
  })
})

describe('Boshlang`ich qoldiq oynasi: faol yozuv va storno', () => {
  it('faol yozuv ko`rsatiladi (tur, summa, izoh), kiritish yo`q', async () => {
    balanceFn.mockResolvedValue({ balance: 500_000, activeOpening: row({}) })
    await mountModal()
    expect(q('opening-active')!.textContent).toContain('eski qarz')
    expect(q('opening-active-kind')!.textContent).toContain('Qarz')
    expect(digits('opening-active-amount')).toBe('800000')
    expect(q('opening-submit')).toBeNull()
    expect(q('money-input')).toBeNull()
  })

  it('manfiy summa avans; storno qilingan yozuv faol hisoblanmaydi', async () => {
    balanceFn.mockResolvedValue({
      balance: 500_000,
      activeOpening: row({ id: 'e2', amount: -250_000, note: null }),
    })
    await mountModal()
    expect(q('opening-active-kind')!.textContent).toContain('Avans')
    expect(digits('opening-active-amount')).toBe('250000')
  })

  it('faol yozuv yo`q bo`lsa kiritish formasi chiqadi', async () => {
    await mountModal()
    expect(q('opening-active')).toBeNull()
    expect(q('opening-submit')).not.toBeNull()
  })

  it('storno: sabab majburiy; keyin yangisini kiritish formasi ochiladi', async () => {
    reverseOpening.mockResolvedValue({})
    balanceFn
      .mockResolvedValueOnce({ balance: 500_000, activeOpening: row({}) })
      .mockResolvedValueOnce({ balance: -300_000, activeOpening: null })
    await mountModal('school_admin', 500_000)
    await click('opening-reverse')
    expect(btn('opening-reverse-submit').disabled).toBe(true)
    await setInput('opening-reason', 'ab')
    expect(btn('opening-reverse-submit').disabled).toBe(true)
    await setInput('opening-reason', 'xato kiritilgan')
    await click('opening-reverse-submit')
    expect(reverseOpening).toHaveBeenCalledWith('e1', 'xato kiritilgan')
    expect(wrapper!.emitted('done')![0]).toEqual(['reverse'])
    expect(q('opening-notice')).not.toBeNull()
    expect(q('opening-submit')).not.toBeNull()
    // hozirgi qoldiq yangilangan (serverdan)
    expect(digits('opening-current')).toBe('300000')
    expect(q('opening-current')!.textContent).toContain('avans')
  })

  it('storno xatosi (403) ko`rsatiladi va faol yozuv qoladi', async () => {
    balanceFn.mockResolvedValue({ balance: 500_000, activeOpening: row({}) })
    reverseOpening.mockRejectedValue(
      new ApiError('FORBIDDEN', 'Faqat superadmin storno qila oladi', 403),
    )
    await mountModal()
    await click('opening-reverse')
    await setInput('opening-reason', 'xato kiritilgan')
    await click('opening-reverse-submit')
    expect(q('opening-error')!.textContent).toContain('superadmin')
    expect(q('opening-reverse-submit')).not.toBeNull()
    expect(wrapper!.emitted('done')).toBeFalsy()
  })
})
