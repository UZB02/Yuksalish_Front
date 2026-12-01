import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { useAuthStore } from '@/stores/auth'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { useConfirm } from '@/composables/useConfirm'
import ParentInviteModal from './ParentInviteModal.vue'

vi.mock('@/api/schools.api', () => ({
  schoolsApi: { get: vi.fn(async () => ({ name: '12-maktab' })) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const invite = {
  studentId: 's1',
  fullName: 'Aliyev Vali',
  code: 'ABCD-2345',
  expiresAt: '2026-12-31T00:00:00.000Z',
}

function mountModal(props: Record<string, unknown> = {}) {
  return mount(ParentInviteModal, {
    props: { open: true, invite, className: '7-A', ...props },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
}

beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().user = { id: 'u1', role: 'school_admin', schoolId: 'sch1' } as never
})
afterEach(() => {
  document.body.innerHTML = ''
  document.body.className = ''
  __resetBodyLock()
  useConfirm().settle(false)
})

describe('ParentInviteModal', () => {
  it('kod va "qayta ko`rsatilmaydi" ogohlantirishi ko`rinadi', () => {
    mountModal()
    expect(document.querySelector('[data-testid="invite-code"]')?.textContent?.trim()).toBe(
      'ABCD-2345',
    )
    expect(document.querySelector('[data-testid="invite-once-warning"]')?.textContent).toContain(
      "qayta ko'rsatilmaydi",
    )
    expect(document.querySelector('[data-testid="invite-copy"]')).not.toBeNull()
    expect(document.querySelector('[data-testid="invite-print"]')).not.toBeNull()
  })

  it('kod yo`q bo`lsa (yopilgach) oyna ham, kod ham yo`q', () => {
    mountModal({ invite: null })
    expect(document.querySelector('[data-testid="invite-code"]')).toBeNull()
  })

  it('nusxa olinmagan holda yopish tasdiq so`raydi; bekor qilinsa yopilmaydi', async () => {
    const w = mountModal()
    ;(document.querySelector('[data-testid="invite-close"]') as HTMLElement).click()
    await flushPromises()
    const { state, settle } = useConfirm()
    expect(state.open).toBe(true)
    settle(false)
    await flushPromises()
    expect(w.emitted('close')).toBeUndefined()
  })

  it('nusxa olingach yopish tasdiqsiz ishlaydi', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    const w = mountModal()
    ;(document.querySelector('[data-testid="invite-copy"]') as HTMLElement).click()
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('ABCD-2345')
    ;(document.querySelector('[data-testid="invite-close"]') as HTMLElement).click()
    await flushPromises()
    expect(useConfirm().state.open).toBe(false)
    expect(w.emitted('close')).toHaveLength(1)
  })

  it("chop etish varag'i: maktab, o'quvchi, sinf, kod, manzil, muddat", async () => {
    mountModal()
    await flushPromises()
    const sheet = document.querySelector('[data-testid="invite-print-sheet"]')
    expect(sheet).not.toBeNull()
    const text = sheet!.textContent ?? ''
    expect(text).toContain('12-maktab')
    expect(text).toContain('Aliyev Vali')
    expect(text).toContain('7-A')
    expect(text).toContain('ABCD-2345')
    expect(text).toContain('parents.yuksalish-edu.uz')
  })
})
