import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { parentsApi } from '@/api/parents.api'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { useConfirm } from '@/composables/useConfirm'
import ClassInvitesModal from './ClassInvitesModal.vue'

vi.mock('@/api/parents.api', () => ({ parentsApi: { inviteClass: vi.fn() } }))
vi.mock('@/api/schools.api', () => ({
  schoolsApi: { get: vi.fn(async () => ({ name: '12-maktab' })) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const expiresAt = '2026-12-31T00:00:00.000Z'
const result = {
  class: { id: 'c1', name: '7-A' },
  count: 2,
  items: [
    { studentId: 's1', fullName: 'Aliyev A', className: '7-A', code: 'AAAA-2222', expiresAt },
    { studentId: 's2', fullName: 'Valiyev B', className: '7-A', code: 'BBBB-3333', expiresAt },
  ],
}
const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null

function mountModal() {
  return mount(ClassInvitesModal, {
    props: { open: true, classId: 'c1', className: '7-A' },
    global: { plugins: [i18n, createPinia()] },
    attachTo: document.body,
  })
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.mocked(parentsApi.inviteClass).mockResolvedValue(result)
})
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
  useConfirm().settle(false)
  vi.clearAllMocks()
})

describe('ClassInvitesModal', () => {
  it('avval eski kodlar bekor bo`lishi haqida tasdiq so`raydi; rad etilsa API chaqirilmaydi', async () => {
    mountModal()
    q('class-invites-generate')!.click()
    await flushPromises()
    const { state, settle } = useConfirm()
    expect(state.open).toBe(true)
    expect(state.options.message).toContain('bekor')
    settle(false)
    await flushPromises()
    expect(parentsApi.inviteClass).not.toHaveBeenCalled()
  })

  it('tasdiqdan keyin kodlar ro`yxati, ogohlantirish va chop etish varag`i chiqadi', async () => {
    mountModal()
    q('class-invites-generate')!.click()
    await flushPromises()
    useConfirm().settle(true)
    await flushPromises()
    expect(parentsApi.inviteClass).toHaveBeenCalledWith('c1', { skipLinked: true })
    expect(document.querySelectorAll('[data-testid="class-invite-row"]')).toHaveLength(2)
    expect(q('class-invites-once-warning')).not.toBeNull()
    expect(document.querySelectorAll('[data-testid="invite-card"]')).toHaveLength(2)
    expect(q('invite-print-sheet')!.textContent).toContain('BBBB-3333')
  })

  it('chop etilmagan kodlar bilan yopish tasdiq so`raydi', async () => {
    const w = mountModal()
    q('class-invites-generate')!.click()
    await flushPromises()
    useConfirm().settle(true)
    await flushPromises()
    q('class-invites-done')!.click()
    await flushPromises()
    expect(useConfirm().state.open).toBe(true)
    useConfirm().settle(true)
    await flushPromises()
    expect(w.emitted('close')).toHaveLength(1)
  })
})
