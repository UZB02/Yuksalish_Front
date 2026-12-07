import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import type { BulkCreatePreview } from '@/api/finance.api'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import BulkContractsModal from './BulkContractsModal.vue'

const feePlans = vi.fn()
const classesList = vi.fn()
const preview = vi.fn()
const confirm = vi.fn()

vi.mock('@/api/finance.api', () => ({
  financeApi: {
    classes: (...a: unknown[]) => classesList(...a),
    feePlans: (...a: unknown[]) => feePlans(...a),
    bulkContractsPreview: (...a: unknown[]) => preview(...a),
    bulkContractsConfirm: (...a: unknown[]) => confirm(...a),
  },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const PLAN = {
  id: 'p1',
  name: '5-9 sinflar',
  classIds: ['k1', 'k2'],
  gradeLevels: [],
  monthlyAmount: 1_500_000,
}
const CLASSES = [
  { id: 'k1', name: '5-A', grade: 5 },
  { id: 'k2', name: '5-B', grade: 5 },
  { id: 'k3', name: '10-A', grade: 10 },
]
const P: BulkCreatePreview = {
  academicYearId: 'y1',
  feePlanId: 'p1',
  classIds: ['k1', 'k2'],
  counts: { students: 5, skipped: 2, toCreate: 3 },
  skipped: [
    { studentId: 's1', fullName: 'Aliyev A', className: '5-A', reason: 'active' },
    { studentId: 's2', fullName: 'Valiyev V', className: '5-B', reason: 'draft' },
  ],
  toCreate: [
    {
      studentId: 's3',
      fullName: 'Karimov K',
      className: '5-A',
      payer: { linkId: 'l1', fullName: 'Ota' },
    },
    { studentId: 's4', fullName: 'Sodiqov S', className: '5-A', payer: null },
    { studentId: 's5', fullName: 'Tursunov T', className: '5-B', payer: null },
  ],
  plan: { id: 'p1', name: '5-9 sinflar', monthlyAmount: 1_500_000 },
  startDate: '2026-12-01',
  startPeriod: '2026-12',
  firstMonthFactor: { num: 1, den: 2, billable: true, note: 'Birinchi oy 1/2 qismi hisoblanadi' },
  pastMonths: 3,
  catchUpTotal: 13_500_000,
  currentMonthTotal: 2_250_000,
  requiresApprove: true,
  previewHash: 'a'.repeat(64),
}
const RESULT = {
  operationId: 'op1',
  kind: 'contracts.create',
  idempotent: false,
  createdAt: '2026-12-07T10:00:00Z',
  result: {
    counts: { students: 5, skipped: 2, created: 3 },
    contractIds: ['c1', 'c2', 'c3'],
    numbers: { first: 'SH-2026-0001', last: 'SH-2026-0003' },
    plan: { id: 'p1', name: '5-9 sinflar' },
    startDate: '2026-12-01',
    startPeriod: '2026-12',
    chargeStatus: 'done' as const,
    charged: { contracts: 3, months: 12 },
    chargeErrors: [] as { contractId: string; message: string }[],
  },
}

let wrapper: VueWrapper | null = null
async function mountModal(role: Role = 'school_admin', permissions = ['finance.manage']) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('t', { id: 'u1', role, schoolId: 's1', permissions } as unknown as User)
  wrapper = mount(BulkContractsModal, {
    props: { open: true, years: [{ value: 'y1', label: '2026-2027' }], defaultYearId: 'y1' },
    global: { plugins: [pinia, i18n] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const all = (id: string) =>
  Array.from(document.body.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`))
const btn = (id: string) => q(id) as HTMLButtonElement
async function setSelect(id: string, value: string) {
  const s = q(id) as HTMLSelectElement
  s.value = value
  s.dispatchEvent(new Event('change'))
  await flushPromises()
}
async function setCheck(el: Element, v: boolean) {
  const i = el.querySelector('input') as HTMLInputElement
  i.checked = v
  i.dispatchEvent(new Event('change'))
  await flushPromises()
}
async function click(id: string) {
  btn(id).click()
  await flushPromises()
}
async function toStep2() {
  await setSelect('bulk-plan', 'p1')
  await setCheck(q('bulk-all-classes')!, true)
  await click('bulk-preview')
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

describe('Ommaviy yaratish ustasi', () => {
  it('faqat faol tarif so`raladi; faqat tarifga mos sinflar ko`rinadi; tarifsiz sinf yo`q', async () => {
    await mountModal()
    expect(feePlans.mock.calls[0]![0]).toMatchObject({ academicYearId: 'y1', isActive: true })
    expect(q('bulk-classes')).toBeNull()
    await setSelect('bulk-plan', 'p1')
    const names = all('bulk-class').map((e) => e.textContent!.replace(/\s+/g, ' '))
    expect(names).toHaveLength(2)
    expect(names.join('|')).not.toContain('10-A')
    expect(btn('bulk-preview').disabled).toBe(true)
  })

  it('sinflar yiqilsa ham tariflar ko`rinadi (xato matni bilan)', async () => {
    classesList.mockRejectedValue(new ApiError('FORBIDDEN', 'Ruxsat yo`q', 403))
    await mountModal()
    const labels = Array.from((q('bulk-plan') as HTMLSelectElement).options).map(
      (o) => o.textContent,
    )
    expect(labels.join('|')).toContain('5-9 sinflar')
  })

  it('tarifda sinf/daraja bo`sh bo`lsa — hamma sinf', async () => {
    feePlans.mockResolvedValue({ items: [{ ...PLAN, classIds: [], gradeLevels: [] }], meta: {} })
    await mountModal()
    await setSelect('bulk-plan', 'p1')
    expect(all('bulk-class')).toHaveLength(3)
  })

  it('o`tgan sana tanlansa finance.approve ogohlantirishi chiqadi', async () => {
    await mountModal()
    expect(q('bulk-past-warn')).toBeNull()
    const d = q('bulk-start') as HTMLInputElement
    d.value = '2020-01-01'
    d.dispatchEvent(new Event('input'))
    await flushPromises()
    expect(q('bulk-past-warn')!.textContent).toContain('finance.approve')
  })

  it('sinov hisobi: so`rov tanlovlar bilan ketadi, jadval, "hech narsa yozilmagan", sabab ro`yxati', async () => {
    await mountModal()
    await toStep2()
    expect(preview).toHaveBeenCalledTimes(1)
    expect(preview.mock.calls[0]![0]).toMatchObject({
      academicYearId: 'y1',
      feePlanId: 'p1',
      classIds: ['k1', 'k2'],
    })
    expect(preview.mock.calls[0]![0].startDate).toMatch(/^\d{4}-\d{2}-01$/)
    expect(q('bulk-dry-badge')!.textContent).toContain('Hali hech narsa yozilmagan')
    expect(q('bulk-to-create')!.textContent!.trim()).toBe('3')
    expect(q('bulk-no-payer')!.textContent!.trim()).toBe('2')
    expect(q('bulk-start-period')!.textContent!.trim()).toBe('2026-12')
    expect(q('bulk-first-note')!.textContent).toContain('1/2')
    expect(q('bulk-catchup')!.textContent!.replace(/\s/g, '')).toContain('13500000')
    expect(all('bulk-skip-group')).toHaveLength(2)
    expect(confirm).not.toHaveBeenCalled()
  })

  it('toCreate = 0: "Keyingi" o`chiq, yaratish bosqichiga o`tib bo`lmaydi', async () => {
    preview.mockResolvedValue({
      ...P,
      counts: { students: 2, skipped: 2, toCreate: 0 },
      toCreate: [],
    })
    await mountModal()
    await toStep2()
    expect(q('bulk-none')).not.toBeNull()
    expect(btn('bulk-next').disabled).toBe(true)
    await click('bulk-next')
    expect(q('bulk-confirm')).toBeNull()
  })

  it('tasdiq: tugma "N ta shartnomani yaratish", previewHash + kalit yuboriladi, natija diapazoni, done', async () => {
    confirm.mockResolvedValue(RESULT)
    const w = await mountModal()
    await toStep2()
    await click('bulk-next')
    expect(btn('bulk-confirm').textContent).toContain('3 ta shartnomani yaratish')
    await click('bulk-confirm')
    expect(confirm).toHaveBeenCalledTimes(1)
    const body = confirm.mock.calls[0]![0]
    expect(body.previewHash).toBe(P.previewHash)
    expect(body.idempotencyKey).toMatch(/^[A-Za-z0-9_.-]{8,100}$/)
    expect(body.classIds).toEqual(['k1', 'k2'])
    expect(w.emitted('done')).toHaveLength(1)
    expect(q('bulk-result-range')!.textContent).toContain('SH-2026-0001')
    expect(q('bulk-result-range')!.textContent).toContain('SH-2026-0003')
    expect(q('bulk-charge-errors')).toBeNull()
    expect(q('bulk-confirm')).toBeNull()
  })

  it('chargeErrors bo`lsa natijada ogohlantirish chiqadi', async () => {
    confirm.mockResolvedValue({
      ...RESULT,
      result: {
        ...RESULT.result,
        chargeStatus: 'partial',
        chargeErrors: [{ contractId: 'c1', message: 'x' }],
      },
    })
    await mountModal()
    await toStep2()
    await click('bulk-next')
    await click('bulk-confirm')
    expect(q('bulk-charge-errors')!.textContent).toContain('1 ta')
  })

  it('ikki marta bosish bloklangan (kutish vaqtida bitta so`rov)', async () => {
    let release!: (v: unknown) => void
    confirm.mockReturnValue(new Promise((r) => (release = r)))
    await mountModal()
    await toStep2()
    await click('bulk-next')
    btn('bulk-confirm').click()
    btn('bulk-confirm').click()
    await flushPromises()
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(btn('bulk-confirm').disabled).toBe(true)
    release(RESULT)
    await flushPromises()
  })

  it('xatodan keyin qayta bosish O`SHA kalit bilan ketadi', async () => {
    confirm.mockRejectedValueOnce(new ApiError('NETWORK', 'Network Error', 0))
    confirm.mockResolvedValueOnce({ ...RESULT, idempotent: true })
    await mountModal()
    await toStep2()
    await click('bulk-next')
    await click('bulk-confirm')
    expect(q('bulk-error')).not.toBeNull()
    await click('bulk-confirm')
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(confirm.mock.calls[1]![0].idempotencyKey).toBe(confirm.mock.calls[0]![0].idempotencyKey)
  })

  it('409: yangi preview avtomatik, xabar, 2-qadamga qaytadi, yangi hash va yangi kalit bilan', async () => {
    confirm.mockRejectedValueOnce(new ApiError('CONFLICT', 'Ro`yxat o`zgargan', 409))
    confirm.mockResolvedValueOnce(RESULT)
    await mountModal()
    await toStep2()
    await click('bulk-next')
    preview.mockResolvedValue({
      ...P,
      previewHash: 'b'.repeat(64),
      counts: { students: 5, skipped: 3, toCreate: 2 },
    })
    await click('bulk-confirm')
    expect(preview).toHaveBeenCalledTimes(2)
    expect(q('bulk-notice')!.textContent).toContain('Ma`lumot'.replace('`', "'"))
    expect(q('bulk-to-create')!.textContent!.trim()).toBe('2')
    await click('bulk-next')
    await click('bulk-confirm')
    expect(confirm.mock.calls[1]![0].previewHash).toBe('b'.repeat(64))
    expect(confirm.mock.calls[1]![0].idempotencyKey).not.toBe(
      confirm.mock.calls[0]![0].idempotencyKey,
    )
  })

  it('403: server sababi ko`rsatiladi', async () => {
    confirm.mockRejectedValue(
      new ApiError('FORBIDDEN', 'O`tgan oyga shartnoma uchun finance.approve kerak', 403),
    )
    await mountModal()
    await toStep2()
    await click('bulk-next')
    await click('bulk-confirm')
    expect(q('bulk-error')!.textContent).toContain('finance.approve kerak')
  })

  it('parametr o`zgarsa preview tozalanadi va 1-qadamga qaytadi (qayta olish majburiy)', async () => {
    await mountModal()
    await toStep2()
    expect(q('bulk-step2')).not.toBeNull()
    await click('bulk-cancel') // orqaga
    expect(q('bulk-step1')).not.toBeNull()
    await setCheck(all('bulk-class')[0]!, false)
    await click('bulk-preview')
    expect(preview).toHaveBeenCalledTimes(2)
    expect(preview.mock.calls[1]![0].classIds).toEqual(['k2'])
  })
})
