import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import type { OpeningImportPreview, OpeningImportRow } from '@/api/finance.api'
import type { Role, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import OpeningImportModal from './OpeningImportModal.vue'

const template = vi.fn()
const preview = vi.fn()
const confirm = vi.fn()
const errorsFile = vi.fn()

vi.mock('@/api/finance.api', () => ({
  financeApi: {
    openingTemplate: (...a: unknown[]) => template(...a),
    openingImportPreview: (...a: unknown[]) => preview(...a),
    openingImportConfirm: (...a: unknown[]) => confirm(...a),
    openingImportErrors: (...a: unknown[]) => errorsFile(...a),
  },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const mkRow = (
  n: number,
  status: OpeningImportRow['status'],
  over: Partial<OpeningImportRow> = {},
): OpeningImportRow => ({
  row: n,
  status,
  data: {
    studentCode: `S${n}`,
    studentName: `O'quvchi ${n}`,
    className: '5-A',
    kind: 'debt',
    amount: 100_000,
    note: null,
  },
  student: status === 'error' ? null : { fullName: `O'quvchi ${n}`, className: '5-A' },
  signedAmount: status === 'error' ? null : 100_000,
  existingEntryId: null,
  needsSuperadmin: false,
  errors: status === 'error' ? ['Kod topilmadi'] : [],
  ...over,
})
const ROWS = [
  mkRow(2, 'ok'),
  mkRow(3, 'ok', { signedAmount: -300_000, data: { ...mkRow(3, 'ok').data, kind: 'advance' } }),
  mkRow(4, 'exists'),
  mkRow(5, 'error'),
]
const P: OpeningImportPreview = {
  importId: 'imp1',
  expiresAt: '2026-12-08T12:00:00Z',
  fileName: 'qoldiq.xlsx',
  fileHash: 'f'.repeat(64),
  previouslyImported: null,
  previewHash: 'a'.repeat(64),
  threshold: 1_000_000,
  needsSuperadmin: false,
  summary: {
    total: 4,
    ok: 2,
    exists: 1,
    error: 1,
    debtTotal: 100_000,
    advanceTotal: 300_000,
    needsSuperadmin: 0,
  },
  rows: ROWS,
}
const RESULT = {
  operationId: 'op1',
  idempotent: false,
  result: {
    counts: { total: 4, created: 2, exists: 1, error: 1 },
    debtTotal: 100_000,
    advanceTotal: 300_000,
  },
}

let wrapper: VueWrapper | null = null
async function mountModal(role: Role = 'school_admin') {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('t', {
    id: 'u1',
    role,
    schoolId: 's1',
    permissions: ['finance.approve'],
  } as unknown as User)
  wrapper = mount(OpeningImportModal, {
    props: { open: true },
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
const digits = (id: string) => (q(id)?.textContent ?? '').replace(/\D/g, '')
async function click(id: string) {
  btn(id).click()
  await flushPromises()
}
const FILE = new File(['x'], 'qoldiq.xlsx')
async function pickFile() {
  const input = q('oi-file') as HTMLInputElement
  Object.defineProperty(input, 'files', { value: [FILE], configurable: true })
  input.dispatchEvent(new Event('change'))
  await flushPromises()
}
async function toStep2() {
  await pickFile()
  await click('oi-preview')
}

beforeEach(() => {
  for (const m of [template, preview, confirm, errorsFile]) m.mockReset()
  preview.mockResolvedValue(P)
  template.mockResolvedValue('shablon.xlsx')
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('Boshlang`ich qoldiq importi ustasi', () => {
  it('1-qadam: fayl tanlanmaguncha "Tekshirish" o`chiq; shablon yuklanadi', async () => {
    await mountModal()
    expect(btn('oi-preview').disabled).toBe(true)
    await click('oi-template')
    expect(template).toHaveBeenCalledTimes(1)
    await pickFile()
    expect(q('oi-file-name')!.textContent).toBe('qoldiq.xlsx')
    expect(btn('oi-preview').disabled).toBe(false)
  })

  it('tekshiruv: kartochkalar, status filtri, xato sabablari, xatolar fayli', async () => {
    await mountModal()
    await toStep2()
    expect(preview).toHaveBeenCalledWith(FILE)
    expect(digits('oi-debt')).toBe('100000')
    expect(digits('oi-advance')).toBe('300000')
    expect(digits('oi-ok')).toBe('2')
    expect(digits('oi-exists')).toBe('1')
    expect(digits('oi-error-count')).toBe('1')
    expect(all('oi-row')).toHaveLength(4)
    await click('oi-filter-error')
    expect(all('oi-row')).toHaveLength(1)
    expect(q('oi-row-errors')!.textContent).toContain('Kod topilmadi')
    await click('oi-filter-ok')
    expect(all('oi-row')).toHaveLength(2)
    await click('oi-errors-file')
    expect(errorsFile).toHaveBeenCalledWith('imp1')
  })

  it('tasdiq matni aniq summalar bilan; tasdiqlansa natija ko`rsatiladi (preview -> confirm)', async () => {
    confirm.mockResolvedValue(RESULT)
    await mountModal()
    await toStep2()
    const text = q('oi-confirm-text')!.textContent!
    expect(text).toMatch(/2 ta o'quvchiga jami/)
    expect(text.replace(/\s/g, '')).toContain('100000')
    expect(text.replace(/\s/g, '')).toContain('300000')
    await click('oi-confirm')
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(confirm.mock.calls[0]![0]).toMatchObject({
      importId: 'imp1',
      previewHash: 'a'.repeat(64),
    })
    expect(typeof confirm.mock.calls[0]![0].idempotencyKey).toBe('string')
    expect(q('oi-result')).not.toBeNull()
    expect(digits('oi-result-created')).toBe('2')
    expect(wrapper!.emitted('done')).toHaveLength(1)
  })

  it('ikki marta bosilsa bir marta yuboriladi; tarmoq xatosidan keyin o`sha kalit', async () => {
    confirm
      .mockRejectedValueOnce(new ApiError('NETWORK', 'Network Error', 0))
      .mockResolvedValueOnce(RESULT)
    await mountModal()
    await toStep2()
    btn('oi-confirm').click()
    btn('oi-confirm').click()
    await flushPromises()
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(q('oi-error')).not.toBeNull()
    await click('oi-confirm')
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(confirm.mock.calls[1]![0].idempotencyKey).toBe(confirm.mock.calls[0]![0].idempotencyKey)
  })

  it('409: yozilmaydi, "Qayta tekshirish" chiqadi; o`sha fayl bilan qayta tekshirilib, yangi kalit bilan tasdiqlanadi', async () => {
    confirm
      .mockRejectedValueOnce(new ApiError('CONFLICT', "Ro'yxat o'zgargan", 409))
      .mockResolvedValueOnce(RESULT)
    await mountModal()
    await toStep2()
    await click('oi-confirm')
    expect(q('oi-confirm')).toBeNull()
    expect(q('oi-recheck')).not.toBeNull()
    expect(q('oi-error')!.textContent).toContain('o`zgargan'.replace('`', "'"))
    // yangi preview: boshqa hash va 1 ta ok qator
    preview.mockResolvedValue({
      ...P,
      previewHash: 'b'.repeat(64),
      summary: { ...P.summary, ok: 1, advanceTotal: 0 },
      rows: [ROWS[0]!],
    })
    await click('oi-recheck')
    expect(preview).toHaveBeenCalledTimes(2)
    expect(preview.mock.calls[1]![0]).toBe(FILE) // fayl qayta tanlanmadi
    expect(q('oi-notice')).not.toBeNull()
    expect(q('oi-confirm')).not.toBeNull()
    expect(digits('oi-ok')).toBe('1')
    await click('oi-confirm')
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(confirm.mock.calls[1]![0].previewHash).toBe('b'.repeat(64))
    expect(confirm.mock.calls[1]![0].idempotencyKey).not.toBe(
      confirm.mock.calls[0]![0].idempotencyKey,
    )
    expect(q('oi-result')).not.toBeNull()
  })

  it('ok=0 bo`lsa "Tasdiqlash" o`chiq', async () => {
    preview.mockResolvedValue({
      ...P,
      summary: { ...P.summary, ok: 0, debtTotal: 0, advanceTotal: 0 },
      rows: [mkRow(2, 'exists'), mkRow(3, 'error')],
    })
    await mountModal()
    await toStep2()
    expect(btn('oi-confirm').disabled).toBe(true)
    expect(q('oi-confirm-text')).toBeNull()
    expect(q('oi-nothing')).not.toBeNull()
    await click('oi-confirm')
    expect(confirm).not.toHaveBeenCalled()
  })

  it('previouslyImported bo`lsa sana bilan sariq ogohlantirish; yo`q bo`lsa chiqmaydi', async () => {
    await mountModal()
    await toStep2()
    expect(q('oi-previous')).toBeNull()
    wrapper!.unmount()
    document.body.innerHTML = ''
    preview.mockResolvedValue({ ...P, previouslyImported: '2026-11-20T09:30:00Z' })
    await mountModal()
    await toStep2()
    expect(q('oi-previous')!.textContent).toContain('2026')
    expect(q('oi-previous')!.textContent).toContain('.11.')
    expect(btn('oi-confirm').disabled).toBe(false)
  })

  it('needsSuperadmin: oddiy admin tasdiqlay olmaydi, superadmin oladi', async () => {
    const big = {
      ...P,
      needsSuperadmin: true,
      summary: { ...P.summary, needsSuperadmin: 1 },
    }
    preview.mockResolvedValue(big)
    await mountModal('school_admin')
    await toStep2()
    expect(q('oi-super')).not.toBeNull()
    expect(btn('oi-confirm').disabled).toBe(true)
    wrapper!.unmount()
    document.body.innerHTML = ''
    await mountModal('superadmin')
    await toStep2()
    expect(q('oi-super')).not.toBeNull()
    expect(btn('oi-confirm').disabled).toBe(false)
  })
})
