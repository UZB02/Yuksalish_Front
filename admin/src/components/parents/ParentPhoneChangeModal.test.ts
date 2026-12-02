import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import { parentsApi } from '@/api/parents.api'
import type { ParentLinkParent } from '@/api/types'
import { __resetBodyLock } from '@/composables/useBodyLock'
import ParentPhoneChangeModal from './ParentPhoneChangeModal.vue'

vi.mock('@/api/parents.api', () => ({ parentsApi: { changePhone: vi.fn() } }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }))
vi.mock('@/composables/useToast', () => ({ useToast: () => toast }))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const parent: ParentLinkParent = {
  id: 'p1',
  fullName: 'Karimova Dilnoza',
  phone: '+998901234567',
  isActive: true,
  activated: true,
  lastLoginAt: null,
  telegramLinked: true,
}
const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLInputElement

async function open() {
  const w = mount(ParentPhoneChangeModal, {
    props: { open: false, parent },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  await w.setProps({ open: true })
  await flushPromises()
  return w
}
async function fill(a: string, b: string, pw = 'Parol123') {
  for (const [id, v] of [
    ['phone-change-phone', a],
    ['phone-change-confirm', b],
    ['phone-change-password', pw],
  ] as const) {
    const el = q(id)
    el.value = v
    el.dispatchEvent(new Event('input'))
  }
  await flushPromises()
  q('phone-change-submit').click()
  await flushPromises()
}

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
  vi.clearAllMocks()
})

describe('ParentPhoneChangeModal', () => {
  it('ogohlantirish matni va +998 maskasi', async () => {
    await open()
    expect(q('phone-change-warning').textContent).toContain(uz.parents.phoneChange.warning)
    const el = q('phone-change-phone')
    el.value = '901234567'
    el.dispatchEvent(new Event('input'))
    await flushPromises()
    expect(el.value).toBe('+998 90 123 45 67')
  })

  it('raqamlar mos kelmasa xato va so`rov yuborilmaydi', async () => {
    await open()
    await fill('901234567', '901234568')
    expect(document.body.textContent).toContain(uz.parents.phoneChange.mismatch)
    expect(parentsApi.changePhone).not.toHaveBeenCalled()
  })

  it('muvaffaqiyat: E.164 raqam va parol yuboriladi, done chiqadi', async () => {
    vi.mocked(parentsApi.changePhone).mockResolvedValue({} as never)
    const w = await open()
    await fill('90 123 45 68', '+998901234568')
    expect(parentsApi.changePhone).toHaveBeenCalledWith('p1', {
      phone: '+998901234568',
      phoneConfirm: '+998901234568',
      currentPassword: 'Parol123',
    })
    expect(w.emitted('done')).toHaveLength(1)
    expect(toast.success).toHaveBeenCalledWith(uz.parents.phoneChange.done)
  })

  it('409: raqam band', async () => {
    vi.mocked(parentsApi.changePhone).mockRejectedValue(new ApiError('CONFLICT', 'x', 409))
    const w = await open()
    await fill('901234568', '901234568')
    expect(document.body.textContent).toContain('Bu raqam boshqa ota-onada band')
    expect(w.emitted('done')).toBeUndefined()
  })

  it('429: limit matni', async () => {
    vi.mocked(parentsApi.changePhone).mockRejectedValue(new ApiError('RATE_LIMITED', 'x', 429))
    await open()
    await fill('901234568', '901234568')
    expect(toast.error).toHaveBeenCalledWith(uz.parents.phoneChange.rateLimited)
  })
})
