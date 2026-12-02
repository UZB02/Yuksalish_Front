import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { parentsApi } from '@/api/parents.api'
import type { ParentLinkItem, StudentParents } from '@/api/types'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { useConfirm } from '@/composables/useConfirm'
import { useAuthStore } from '@/stores/auth'
import StudentParentsSection from './StudentParentsSection.vue'

vi.mock('@/api/parents.api', () => ({
  parentsApi: {
    forStudent: vi.fn(),
    add: vi.fn(),
    invite: vi.fn(),
    updateLink: vi.fn(),
    removeLink: vi.fn(),
  },
}))
vi.mock('@/api/schools.api', () => ({
  schoolsApi: { get: vi.fn(async () => ({ name: 'Maktab' })) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const link = (over: Partial<ParentLinkItem> = {}): ParentLinkItem => ({
  id: 'l1',
  studentId: 's1',
  relation: 'mother',
  status: 'active',
  source: 'admin',
  isPayer: false,
  confirmedAt: null,
  createdAt: '2026-12-01T08:00:00.000Z',
  createdBy: { id: 'u1', fullName: 'Admin Adminov' },
  parent: {
    id: 'p1',
    fullName: 'Karimova Dilnoza',
    phone: '+998901234567',
    isActive: true,
    activated: false,
    lastLoginAt: null,
    telegramLinked: false,
  },
  ...over,
})
const data = (over: Partial<StudentParents> = {}): StudentParents => ({
  student: { id: 's1', fullName: 'Karimov Ali' },
  parents: [link()],
  activeInvite: null,
  ...over,
})
const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null
const mountSection = () =>
  mount(StudentParentsSection, {
    props: { studentId: 's1', studentName: 'Karimov Ali', className: '7-A' },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })

beforeEach(() => {
  setActivePinia(createPinia())
  vi.mocked(parentsApi.forStudent).mockResolvedValue(data())
  vi.mocked(parentsApi.updateLink).mockResolvedValue(link())
  vi.mocked(parentsApi.removeLink).mockResolvedValue({ deleted: true })
})
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
  useConfirm().settle(false)
  vi.clearAllMocks()
})

describe('StudentParentsSection', () => {
  it("ota-onani ism, telefon, kim, holat, manba va kim/qachon bilan ko'rsatadi", async () => {
    const w = mountSection()
    await flushPromises()
    const text = w.get('[data-testid="parent-row"]').text()
    expect(text).toContain('Karimova Dilnoza')
    expect(text).toContain('+998 90 123 45 67')
    expect(text).toContain('Ona')
    expect(text).toContain('Faol')
    expect(text).toContain("Admin qo'shgan")
    expect(text).toContain('Admin Adminov tomonidan')
    expect(text).toContain('Hali kirmagan')
  })

  it("tasdiqlangan telefon belgisi va superadmin uchun 'Telefonni o'zgartirish' menyusi", async () => {
    const l = link()
    vi.mocked(parentsApi.forStudent).mockResolvedValue(
      data({
        parents: [{ ...l, parent: { ...l.parent!, phoneVerifiedAt: '2026-12-01T09:00:00.000Z' } }],
      }),
    )
    const labels = async () => {
      const w = mountSection()
      await flushPromises()
      await w.get('[data-testid^="parent-menu-"]').trigger('click')
      const items = Array.from(document.querySelectorAll('[role="menuitem"]')).map((e) =>
        e.textContent?.trim(),
      )
      return { w, items }
    }
    let r = await labels()
    expect(r.w.find('[data-testid="phone-verified"]').exists()).toBe(true)
    expect(r.items).not.toContain("Telefonni o'zgartirish")
    r.w.unmount()
    document.body.innerHTML = ''
    useAuthStore().user = { id: 'u1', role: 'superadmin' } as never
    r = await labels()
    expect(r.items).toContain("Telefonni o'zgartirish")
  })

  it("bo'sh ro'yxatda tushuntirish chiqadi", async () => {
    vi.mocked(parentsApi.forStudent).mockResolvedValue(data({ parents: [] }))
    const w = mountSection()
    await flushPromises()
    expect(w.find('[data-testid="parents-empty"]').exists()).toBe(true)
  })

  it('taklif kodi: kod faqat bir marta chiqadi, yopilgach xotiradan o`chadi', async () => {
    vi.mocked(parentsApi.invite).mockResolvedValue({
      studentId: 's1',
      fullName: 'Karimov Ali',
      code: 'WXYZ-4567',
      expiresAt: '2027-01-01T00:00:00.000Z',
    })
    const w = mountSection()
    await flushPromises()
    await w.get('[data-testid="parent-invite-btn"]').trigger('click')
    await flushPromises()
    expect(q('invite-code')?.textContent?.trim()).toBe('WXYZ-4567')
    // yopish (nusxa olinmagan: tasdiq)
    q('invite-close')!.click()
    await flushPromises()
    useConfirm().settle(true)
    await flushPromises()
    expect(q('invite-code')).toBeNull()
    expect(document.body.textContent).not.toContain('WXYZ-4567')
  })

  it('amaldagi kod bo`lsa yangisini yaratishdan oldin tasdiq so`raydi', async () => {
    vi.mocked(parentsApi.forStudent).mockResolvedValue(
      data({
        activeInvite: { createdAt: '2026-12-01T00:00:00Z', expiresAt: '2026-12-31T00:00:00Z' },
      }),
    )
    const w = mountSection()
    await flushPromises()
    expect(w.find('[data-testid="parent-active-invite"]').exists()).toBe(true)
    await w.get('[data-testid="parent-invite-btn"]').trigger('click')
    await flushPromises()
    expect(useConfirm().state.open).toBe(true)
    useConfirm().settle(false)
    await flushPromises()
    expect(parentsApi.invite).not.toHaveBeenCalled()
  })

  it('bloklash: tasdiqdan keyin status=blocked yuboriladi', async () => {
    const w = mountSection()
    await flushPromises()
    await w.get('[data-testid="menu-trigger"], [data-testid^="parent-menu-"]').trigger('click')
    const item = Array.from(document.querySelectorAll('[role="menuitem"]')).find((e) =>
      e.textContent?.includes('Bloklash'),
    ) as HTMLElement
    item.click()
    await flushPromises()
    const { state, settle } = useConfirm()
    expect(state.open).toBe(true)
    expect(state.options.variant).toBe('danger')
    expect(parentsApi.updateLink).not.toHaveBeenCalled()
    settle(true)
    await flushPromises()
    expect(parentsApi.updateLink).toHaveBeenCalledWith('l1', { status: 'blocked' })
  })

  it("o'chirish: tasdiq rad etilsa hech narsa o'chmaydi", async () => {
    const w = mountSection()
    await flushPromises()
    await w.get('[data-testid^="parent-menu-"]').trigger('click')
    const item = Array.from(document.querySelectorAll('[role="menuitem"]')).find((e) =>
      e.textContent?.includes("O'chirish"),
    ) as HTMLElement
    item.click()
    await flushPromises()
    useConfirm().settle(false)
    await flushPromises()
    expect(parentsApi.removeLink).not.toHaveBeenCalled()
  })

  it("qo'shish: noto'g'ri telefon yuborilmaydi, to'g'risi yuboriladi", async () => {
    vi.mocked(parentsApi.add).mockResolvedValue(link())
    const w = mountSection()
    await flushPromises()
    await w.get('[data-testid="parent-add-btn"]').trigger('click')
    await flushPromises()
    const phone = document.querySelector('[data-testid="parent-phone"]') as HTMLInputElement
    const name = document.querySelector('[data-testid="parent-name"]') as HTMLInputElement
    phone.value = '123'
    phone.dispatchEvent(new Event('input'))
    name.value = 'Karimov Bahrom'
    name.dispatchEvent(new Event('input'))
    q('parent-submit')!.click()
    await flushPromises()
    expect(parentsApi.add).not.toHaveBeenCalled()
    phone.value = '90 123 45 67'
    phone.dispatchEvent(new Event('input'))
    q('parent-submit')!.click()
    await flushPromises()
    expect(parentsApi.add).toHaveBeenCalledWith('s1', {
      phone: '90 123 45 67',
      fullName: 'Karimov Bahrom',
      relation: 'father',
    })
  })
})
