import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { parentsApi } from '@/api/parents.api'
import { classesApi } from '@/api/classes.api'
import type { ParentLinkRow } from '@/api/types'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { useConfirm } from '@/composables/useConfirm'
import { useAuthStore } from '@/stores/auth'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import ParentsPanel from './ParentsPanel.vue'

vi.mock('@/api/parents.api', () => ({
  parentsApi: { list: vi.fn(), updateLink: vi.fn(), removeLink: vi.fn() },
}))
vi.mock('@/api/classes.api', () => ({ classesApi: { list: vi.fn() } }))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/students/:id', name: 'student-profile', component: { template: '<i/>' } }],
})
const row = (over: Partial<ParentLinkRow> = {}): ParentLinkRow => ({
  id: 'l1',
  studentId: 's1',
  relation: 'father',
  status: 'active',
  source: 'phone_match',
  isPayer: false,
  confirmedAt: null,
  createdAt: '2026-12-01T08:00:00.000Z',
  createdBy: null,
  parent: {
    id: 'p1',
    fullName: 'Karimov Bahrom',
    phone: '+998901234567',
    isActive: true,
    activated: true,
    lastLoginAt: null,
    telegramLinked: false,
  },
  student: { id: 's1', fullName: 'Karimov Ali', classId: 'c1', className: '7-A' },
  ...over,
})
const page = (items: ParentLinkRow[]) => ({
  items,
  meta: { page: 1, limit: 20, total: items.length, totalPages: 1 },
})

function mountPanel() {
  return mount(ParentsPanel, {
    global: { plugins: [i18n, router] },
    attachTo: document.body,
  })
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.mocked(parentsApi.list).mockResolvedValue(page([row()]))
  vi.mocked(parentsApi.updateLink).mockResolvedValue({} as never)
  vi.mocked(classesApi.list).mockResolvedValue({
    items: [{ id: 'c1', name: '7-A' }] as never,
    meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
  })
})
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
  useConfirm().settle(false)
  vi.clearAllMocks()
})

describe('ParentsPanel (maktab linklari)', () => {
  it("ro'yxat: kim, kim bo'ladi, o'quvchi, holat, qaysi yo'l bilan", async () => {
    const w = mountPanel()
    await flushPromises()
    expect(parentsApi.list).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 20, status: undefined }),
    )
    const text = w.text()
    expect(text).toContain('Karimov Bahrom')
    expect(text).toContain('+998 90 123 45 67')
    expect(text).toContain('Ota')
    expect(text).toContain('Karimov Ali')
    expect(text).toContain('7-A')
    expect(text).toContain("Telefon raqami bo'yicha")
    expect(text).toContain('Ota-onaning o')
  })

  it("phoneVerifiedAt bo'lsa 'Telegram orqali tasdiqlangan' belgisi, bo'lmasa yo'q", async () => {
    const r = row()
    vi.mocked(parentsApi.list).mockResolvedValue(
      page([
        { ...r, parent: { ...r.parent!, phoneVerifiedAt: '2026-12-01T09:00:00.000Z' } },
        row({ id: 'l2' }),
      ]),
    )
    const w = mountPanel()
    await flushPromises()
    const badges = w.findAll('[data-testid="phone-verified"]')
    expect(badges).toHaveLength(1)
    expect(badges[0]!.text()).toBe('Telegram orqali tasdiqlangan')
  })

  it("telefonni o'zgartirish tugmasi faqat superadminga", async () => {
    let w = mountPanel()
    await flushPromises()
    expect(w.find('[data-testid="link-phone-change"]').exists()).toBe(false)
    w.unmount()
    useAuthStore().user = { id: 'u1', role: 'superadmin' } as never
    w = mountPanel()
    await flushPromises()
    await w.get('[data-testid="link-phone-change"]').trigger('click')
    await flushPromises()
    expect(document.querySelector('[data-testid="phone-change-warning"]')).not.toBeNull()
  })

  it("holat filtri so'rovga ketadi", async () => {
    const w = mountPanel()
    await flushPromises()
    const select = w.findAllComponents(BaseSelect)[0]!
    select.vm.$emit('update:modelValue', 'blocked')
    await flushPromises()
    expect(parentsApi.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'blocked', page: 1 }),
    )
  })

  it("tezkor bloklash: tasdiqdan keyin status=blocked va ro'yxat qayta yuklanadi", async () => {
    const w = mountPanel()
    await flushPromises()
    await w.get('[data-testid="link-block"]').trigger('click')
    expect(useConfirm().state.open).toBe(true)
    expect(parentsApi.updateLink).not.toHaveBeenCalled()
    useConfirm().settle(true)
    await flushPromises()
    expect(parentsApi.updateLink).toHaveBeenCalledWith('l1', { status: 'blocked' })
    expect(parentsApi.list).toHaveBeenCalledTimes(2)
  })

  it("bloklangan ulanishda 'Blokdan chiqarish' tugmasi chiqadi", async () => {
    vi.mocked(parentsApi.list).mockResolvedValue(page([row({ status: 'blocked' })]))
    const w = mountPanel()
    await flushPromises()
    expect(w.find('[data-testid="link-block"]').exists()).toBe(false)
    expect(w.find('[data-testid="link-unblock"]').exists()).toBe(true)
  })

  it("bo'sh ro'yxat: tushuntirish", async () => {
    vi.mocked(parentsApi.list).mockResolvedValue(page([]))
    const w = mountPanel()
    await flushPromises()
    expect(w.text()).toContain('Ota-onalar hali ulanmagan')
  })
})
