import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import type { BulkAmendPreview } from '@/api/finance.api'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import BulkAmendModal from './BulkAmendModal.vue'

const feePlans = vi.fn()
const classesList = vi.fn()
const preview = vi.fn()
const confirm = vi.fn()

vi.mock('@/api/finance.api', () => ({
  financeApi: {
    classes: (...a: unknown[]) => classesList(...a),
    feePlans: (...a: unknown[]) => feePlans(...a),
    bulkAmendPreview: (...a: unknown[]) => preview(...a),
    bulkAmendConfirm: (...a: unknown[]) => confirm(...a),
  },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const PLAN = {
  id: 'p1',
  name: '5-9 sinflar',
  classIds: [],
  gradeLevels: [],
  monthlyAmount: 1_500_000,
}
const CLASSES = [{ id: 'k1', name: '5-A', grade: 5 }]
const target = (n: number, over: Record<string, unknown> = {}) => ({
  contractId: `c${n}`,
  number: `SH-${n}`,
  status: 'active' as const,
  studentId: `s${n}`,
  studentName: `Talaba ${n}`,
  className: '5-A',
  currentAmount: 1_500_000,
  effectiveFrom: '2027-01',
  newAmount: 1_650_000,
  recalcDelta: 150_000,
  recalcMonths: 1,
  ...over,
})
const P: BulkAmendPreview = {
  effectiveFrom: '2027-01',
  counts: { candidates: 6, targets: 2, skipped: 3, same: 1, custom: 2, outOfTerm: 1 },
  targets: [target(1), target(2, { recalcDelta: 0, recalcMonths: 0 })],
  skipped: [
    { contractId: 'c8', studentName: 'Bir xil', className: '5-A', reason: 'same' },
    { contractId: 'c9', studentName: 'Individual', className: '5-A', reason: 'custom' },
  ],
  recalc: { contracts: 1, months: 1, total: 150_000, absTotal: 150_000 },
  threshold: 1_000_000,
  requiresApprove: true,
  requiresSuperadmin: false,
  yearlyDelta: 3_000_000,
  previewHash: 'a'.repeat(64),
}
const RESULT = {
  operationId: 'op1',
  kind: 'contracts.amend',
  idempotent: false,
  createdAt: '2026-12-07T10:00:00Z',
  result: {
    counts: { ...P.counts, amendments: 2, adjustments: 1 },
    contractIds: ['c1', 'c2'],
    recalc: P.recalc,
    planUpdated: true,
  },
}

let wrapper: VueWrapper | null = null
async function mountModal(
  role: Role = 'school_admin',
  permissions = ['finance.manage', 'finance.approve'],
) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('t', { id: 'u1', role, schoolId: 's1', permissions } as unknown as User)
  wrapper = mount(BulkAmendModal, {
    props: { open: true, years: [{ value: 'y1', label: '2026-2027' }], defaultYearId: 'y1' },
    global: { plugins: [pinia, i18n] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const btn = (id: string) => q(id) as HTMLButtonElement
async function setInput(el: HTMLInputElement | HTMLTextAreaElement, v: string) {
  el.value = v
  el.dispatchEvent(new Event('input'))
  await flushPromises()
}
async function setSelect(id: string, value: string) {
  const s = q(id) as HTMLSelectElement
  s.value = value
  s.dispatchEvent(new Event('change'))
  await flushPromises()
}
async function click(id: string) {
  btn(id).click()
  await flushPromises()
}
async function fillForm() {
  await setSelect('bamend-plan', 'p1')
  await setInput(
    document.body.querySelector('input[inputmode="numeric"]') as HTMLInputElement,
    '1650000',
  )
  await setInput(q('bamend-reason') as HTMLTextAreaElement, 'Narx oshdi')
}
async function toPreview() {
  await fillForm()
  await click('bamend-preview-btn')
}

beforeEach(() => {
  for (const m of [feePlans, classesList, preview, confirm]) m.mockReset()
  feePlans.mockResolvedValue({ items: [PLAN], meta: {} })
  classesList.mockResolvedValue(CLASSES)
  preview.mockResolvedValue(P)
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('Ommaviy summa yangilash', () => {
  it('forma to`liq bo`lmaguncha sinov hisobi tugmasi o`chiq', async () => {
    await mountModal()
    expect(btn('bamend-preview-btn').disabled).toBe(true)
    await fillForm()
    expect(btn('bamend-preview-btn').disabled).toBe(false)
  })

  it('preview so`rovi: parametrlar, standart includeCustom=false, updatePlan=true', async () => {
    await mountModal()
    await toPreview()
    expect(preview).toHaveBeenCalledTimes(1)
    const b = preview.mock.calls[0]![0]
    expect(b).toMatchObject({
      feePlanId: 'p1',
      monthlyAmount: 1_650_000,
      reason: 'Narx oshdi',
      includeCustom: false,
      updatePlan: true,
    })
    expect(b.effectiveFrom).toMatch(/^\d{4}-\d{2}$/)
    expect(b.classIds).toBeUndefined()
  })

  it('preview: soni, o`tkazilganlar ajratib, jadval, qayta hisob bloki, yillik farq, belgilar', async () => {
    await mountModal()
    await toPreview()
    expect(q('bamend-targets')!.textContent!.trim()).toBe('2')
    expect(q('bamend-skipped')!.textContent).toContain('1')
    expect(document.body.querySelectorAll('[data-testid="bamend-row"]')).toHaveLength(2)
    expect(q('bamend-recalc')!.textContent!.replace(/\s/g, '')).toContain('+150000')
    expect(q('bamend-yearly')!.textContent!.replace(/\s/g, '')).toBe('+3000000')
    expect(q('bamend-approve-badge')).not.toBeNull()
    expect(q('bamend-super-badge')).toBeNull()
    expect(q('bamend-same')).not.toBeNull()
    expect(q('bamend-custom-skipped')).not.toBeNull()
    expect(confirm).not.toHaveBeenCalled()
  })

  it('tasdiq: previewHash + kalit, natija, done; qayta hisobsiz (approve talab qilinmaydi)', async () => {
    confirm.mockResolvedValue(RESULT)
    const w = await mountModal()
    await toPreview()
    await click('bamend-confirm')
    const body = confirm.mock.calls[0]![0]
    expect(body.previewHash).toBe(P.previewHash)
    expect(body.idempotencyKey).toMatch(/^[A-Za-z0-9_.-]{8,100}$/)
    expect(w.emitted('done')).toHaveLength(1)
    expect(q('bamend-result-count')!.textContent).toContain('2 ta')
  })

  it('xatodan keyin qayta bosish O`SHA kalit bilan ketadi', async () => {
    confirm.mockRejectedValueOnce(new ApiError('NETWORK', 'Network Error', 0))
    confirm.mockResolvedValueOnce({ ...RESULT, idempotent: true })
    await mountModal()
    await toPreview()
    await click('bamend-confirm')
    expect(q('bamend-error')).not.toBeNull()
    await click('bamend-confirm')
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(confirm.mock.calls[1]![0].idempotencyKey).toBe(confirm.mock.calls[0]![0].idempotencyKey)
  })

  it('409: yangi preview avtomatik, xabar, yangi hash va yangi kalit', async () => {
    confirm.mockRejectedValueOnce(new ApiError('CONFLICT', 'Shartnoma o`zgargan', 409))
    confirm.mockResolvedValueOnce(RESULT)
    await mountModal()
    await toPreview()
    preview.mockResolvedValue({ ...P, previewHash: 'c'.repeat(64) })
    await click('bamend-confirm')
    expect(preview).toHaveBeenCalledTimes(2)
    expect(q('bamend-notice')!.textContent).toContain("Ma'lumot o'zgardi")
    await click('bamend-confirm')
    expect(confirm.mock.calls[1]![0].previewHash).toBe('c'.repeat(64))
    expect(confirm.mock.calls[1]![0].idempotencyKey).not.toBe(
      confirm.mock.calls[0]![0].idempotencyKey,
    )
  })

  it('403: server sababi ko`rsatiladi', async () => {
    confirm.mockRejectedValue(new ApiError('FORBIDDEN', 'Faqat superadmin tasdiqlaydi', 403))
    await mountModal()
    await toPreview()
    await click('bamend-confirm')
    expect(q('bamend-error')!.textContent).toContain('Faqat superadmin')
  })

  it('requiresSuperadmin: oddiy admin uchun tasdiq o`chiq + sabab; superadmin uchun yoqiq', async () => {
    preview.mockResolvedValue({ ...P, requiresSuperadmin: true })
    await mountModal()
    await toPreview()
    expect(btn('bamend-confirm').disabled).toBe(true)
    expect(q('bamend-locked')!.textContent).toContain('superadmin')
    expect(q('bamend-super-badge')).not.toBeNull()
    wrapper!.unmount()
    document.body.innerHTML = ''
    await mountModal('superadmin', [])
    await toPreview()
    expect(btn('bamend-confirm').disabled).toBe(false)
  })

  it('requiresApprove, lekin finance.approve yo`q: tasdiq o`chiq', async () => {
    await mountModal('school_admin', ['finance.manage'])
    await toPreview()
    expect(btn('bamend-confirm').disabled).toBe(true)
    expect(q('bamend-locked')).not.toBeNull()
  })

  it('targets = 0: tasdiq o`chiq', async () => {
    preview.mockResolvedValue({ ...P, targets: [], counts: { ...P.counts, targets: 0 } })
    await mountModal()
    await toPreview()
    expect(q('bamend-none')).not.toBeNull()
    expect(btn('bamend-confirm').disabled).toBe(true)
  })

  it('parametr o`zgarsa preview eskiradi: formaga qaytadi, qayta olish majburiy', async () => {
    await mountModal()
    await toPreview()
    expect(q('bamend-preview')).not.toBeNull()
    await click('bamend-cancel') // orqaga
    const cb = document.body.querySelector(
      '[data-testid="bamend-custom"] input',
    ) as HTMLInputElement
    cb.checked = true
    cb.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(q('bamend-preview')).toBeNull()
    await click('bamend-preview-btn')
    expect(preview).toHaveBeenCalledTimes(2)
    expect(preview.mock.calls[1]![0].includeCustom).toBe(true)
  })
})
