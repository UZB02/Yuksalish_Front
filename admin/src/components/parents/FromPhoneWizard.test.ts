import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { parentsApi } from '@/api/parents.api'
import { toApiError } from '@/api/errors'
import type { FromPhonePreview, SchoolClass } from '@/api/types'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { useConfirm } from '@/composables/useConfirm'
import FromPhoneWizard from './FromPhoneWizard.vue'

vi.mock('@/api/parents.api', () => ({
  parentsApi: { fromPhonePreview: vi.fn(), fromPhoneConfirm: vi.fn() },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const preview: FromPhonePreview = {
  counts: {
    students: 30,
    withPhone: 20,
    toCreate: 14,
    newParents: 11,
    alreadyLinked: 2,
    suspicious: 1,
    invalid: 2,
    foreign: 0,
    multiple: 1,
    notMobile: 0,
  },
  samples: [{ studentId: 's1', fullName: 'Aliyev A', className: '7-A', phone: '+998901234567' }],
  skipped: [
    { fullName: 'Valiyev B', className: '7-A', reason: 'suspicious', value: '+998711234567' },
    { fullName: 'Soliyev C', className: '7-B', reason: 'invalid', value: '12' },
  ],
}
const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null
const mountWizard = () =>
  mount(FromPhoneWizard, {
    props: { open: true, classes: [{ id: 'c1', name: '7-A' }] as SchoolClass[] },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })

beforeEach(() => {
  vi.mocked(parentsApi.fromPhonePreview).mockResolvedValue(preview)
  vi.mocked(parentsApi.fromPhoneConfirm).mockResolvedValue({
    created: 14,
    newParents: 11,
    skipped: 0,
  })
})
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
  useConfirm().settle(false)
  vi.clearAllMocks()
})

describe('FromPhoneWizard', () => {
  it("tekshiruvgacha yaratish tugmasi yo'q; preview hech narsa yaratmaydi", async () => {
    mountWizard()
    expect(q('wizard-confirm')).toBeNull()
    q('wizard-check')!.click()
    await flushPromises()
    expect(parentsApi.fromPhonePreview).toHaveBeenCalledWith(undefined)
    expect(parentsApi.fromPhoneConfirm).not.toHaveBeenCalled()
    expect(q('wizard-count-toCreate')?.textContent?.trim()).toBe('14')
    expect(q('wizard-count-newParents')?.textContent?.trim()).toBe('11')
  })

  it("o'tkazib yuboriladiganlar sabablari bilan ko'rsatiladi", async () => {
    mountWizard()
    q('wizard-check')!.click()
    await flushPromises()
    const skipped = q('wizard-skipped')!.textContent ?? ''
    expect(skipped).toContain('Valiyev B')
    expect(skipped).toContain('Shubhali')
    expect(skipped).toContain("Raqam noto'g'ri")
  })

  it('tasdiq -> yaratish: kutilgan son bilan chaqiriladi va natija ko`rsatiladi', async () => {
    const w = mountWizard()
    q('wizard-check')!.click()
    await flushPromises()
    expect(q('wizard-confirm')!.textContent).toContain('14')
    q('wizard-confirm')!.click()
    await flushPromises()
    const { state, settle } = useConfirm()
    expect(state.open).toBe(true)
    expect(parentsApi.fromPhoneConfirm).not.toHaveBeenCalled()
    settle(true)
    await flushPromises()
    expect(parentsApi.fromPhoneConfirm).toHaveBeenCalledWith(14, undefined)
    expect(q('wizard-created')?.textContent).toContain("14 ta ulanish qo'shildi")
    expect(w.emitted('done')).toHaveLength(1)
  })

  it('409 (ma`lumot o`zgargan): natija o`chadi va qayta tekshirish so`raladi', async () => {
    vi.mocked(parentsApi.fromPhoneConfirm).mockRejectedValue(
      toApiError({
        isAxiosError: true,
        response: {
          status: 409,
          data: { success: false, error: { code: 'CONFLICT', message: 'x' } },
        },
      }),
    )
    mountWizard()
    q('wizard-check')!.click()
    await flushPromises()
    q('wizard-confirm')!.click()
    await flushPromises()
    useConfirm().settle(true)
    await flushPromises()
    expect(q('wizard-stale')).not.toBeNull()
    expect(q('wizard-confirm')).toBeNull()
    expect(q('wizard-preview')).toBeNull()
  })

  it("yaratiladigan ulanish 0 bo'lsa tasdiq tugmasi yo'q", async () => {
    vi.mocked(parentsApi.fromPhonePreview).mockResolvedValue({
      ...preview,
      counts: { ...preview.counts, toCreate: 0 },
      samples: [],
    })
    mountWizard()
    q('wizard-check')!.click()
    await flushPromises()
    expect(q('wizard-confirm')).toBeNull()
    expect(q('wizard-nothing')).not.toBeNull()
  })
})
