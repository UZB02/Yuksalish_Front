import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { parentAnnouncementsApi } from '@/api/parentAnnouncements.api'
import type { Announcement } from '@/api/types'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { useConfirm } from '@/composables/useConfirm'
import ParentAnnouncementsPanel from './ParentAnnouncementsPanel.vue'

vi.mock('@/api/parentAnnouncements.api', () => ({
  parentAnnouncementsApi: { list: vi.fn(), withdraw: vi.fn(), get: vi.fn(), recipients: vi.fn() },
}))
vi.mock('@/components/parents/AnnouncementComposeModal.vue', () => ({
  default: { props: ['open'], template: '<div data-testid="compose" :data-open="open" />' },
}))
vi.mock('@/components/parents/AnnouncementDetailModal.vue', () => ({
  default: {
    props: ['announcementId'],
    template: '<div data-testid="detail" :data-id="announcementId" />',
  },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })

const ann = (over: Partial<Announcement> = {}): Announcement => ({
  id: 'a1',
  title: 'Ertaga ota-onalar majlisi',
  body: 'Matn',
  importance: 'important',
  status: 'sending',
  audience: { type: 'school', classes: [], studentCount: null },
  authorRole: 'school_admin',
  authorName: 'A. Karimov',
  expiresAt: null,
  withdrawnAt: null,
  createdAt: new Date().toISOString(),
  stats: {
    recipients: 412,
    tgQueued: 54,
    tgSent: 358,
    tgFailed: 0,
    noTelegram: 54,
    read: 301,
    acknowledged: 244,
  },
  ...over,
})
const page = (items: Announcement[]) => ({
  items,
  meta: { page: 1, limit: 20, total: items.length, totalPages: 1 },
})

const mountPanel = () =>
  mount(ParentAnnouncementsPanel, { global: { plugins: [i18n] }, attachTo: document.body })

beforeEach(() => {
  setActivePinia(createPinia())
  vi.mocked(parentAnnouncementsApi.list).mockResolvedValue(page([ann()]))
  vi.mocked(parentAnnouncementsApi.withdraw).mockResolvedValue(ann({ status: 'withdrawn' }))
})
afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
  __resetBodyLock()
  useConfirm().settle(false)
  vi.clearAllMocks()
})

describe("ParentAnnouncementsPanel (E'lonlar yorlig'i)", () => {
  it("ro'yxat, holat chipi, KPI va muhim belgisi", async () => {
    const w = mountPanel()
    await flushPromises()
    const text = w.text()
    expect(text).toContain('Ertaga ota-onalar majlisi')
    expect(text).toContain('Muhim')
    expect(text).toContain('Butun maktab')
    expect(w.find('[data-testid="announce-status"]').text()).toBe('Yuborilmoqda')
    expect(w.find('[data-testid="kpi-sentMonth"]').text()).toContain('1')
    expect(w.find('[data-testid="kpi-avgRead"]').text()).toContain('73%')
    // "Bugungi limit" kartasi yo'q: backend bermaydi
    expect(w.findAll('[data-testid^="kpi-"]')).toHaveLength(3)
    w.unmount()
  })

  it("'Yuborilmoqda' bo'lsa 5 s da bir yangilanadi, 'Yuborildi' bo'lgach to'xtaydi", async () => {
    vi.useFakeTimers()
    const w = mountPanel()
    await vi.advanceTimersByTimeAsync(0)
    const calls = () => vi.mocked(parentAnnouncementsApi.list).mock.calls.length
    const afterMount = calls()
    await vi.advanceTimersByTimeAsync(5000)
    expect(calls()).toBeGreaterThan(afterMount)

    vi.mocked(parentAnnouncementsApi.list).mockResolvedValue(page([ann({ status: 'sent' })]))
    await vi.advanceTimersByTimeAsync(5000) // shu yangilanish 'sent' ni olib keladi
    await vi.advanceTimersByTimeAsync(0)
    expect(w.find('[data-testid="announce-status"]').text()).toBe('Yuborildi')
    const settled = calls()
    await vi.advanceTimersByTimeAsync(30000)
    expect(calls()).toBe(settled)
    w.unmount()
  })

  it("hammasi 'Yuborildi' bo'lsa umuman yangilanmaydi", async () => {
    vi.useFakeTimers()
    vi.mocked(parentAnnouncementsApi.list).mockResolvedValue(page([ann({ status: 'sent' })]))
    const w = mountPanel()
    await vi.advanceTimersByTimeAsync(0)
    const n = vi.mocked(parentAnnouncementsApi.list).mock.calls.length
    await vi.advanceTimersByTimeAsync(30000)
    expect(vi.mocked(parentAnnouncementsApi.list).mock.calls.length).toBe(n)
    w.unmount()
  })

  it("'Yangi e'lon' tugmasi oynani ochadi", async () => {
    const w = mountPanel()
    await flushPromises()
    expect(w.find('[data-testid="compose"]').attributes('data-open')).toBe('false')
    await w.find('[data-testid="announce-new"]').trigger('click')
    expect(w.find('[data-testid="compose"]').attributes('data-open')).toBe('true')
    w.unmount()
  })

  it('qator menyusi: Qaytarib olish tasdiqdan keyin chaqiriladi; bekor qilinsa chaqirilmaydi', async () => {
    const w = mountPanel()
    await flushPromises()
    await w.find('[data-testid="announce-menu"]').trigger('click')
    await flushPromises()
    ;(document.body.querySelector('[data-testid="menu-item-withdraw"]') as HTMLElement).click()
    await flushPromises()
    expect(useConfirm().state.open).toBe(true)
    useConfirm().settle(false)
    await flushPromises()
    expect(parentAnnouncementsApi.withdraw).not.toHaveBeenCalled()

    await w.find('[data-testid="announce-menu"]').trigger('click')
    await flushPromises()
    ;(document.body.querySelector('[data-testid="menu-item-withdraw"]') as HTMLElement).click()
    await flushPromises()
    useConfirm().settle(true)
    await flushPromises()
    expect(parentAnnouncementsApi.withdraw).toHaveBeenCalledWith('a1')
    w.unmount()
  })

  it("qator menyusi: Ko'rish tafsilot oynasini ochadi", async () => {
    const w = mountPanel()
    await flushPromises()
    await w.find('[data-testid="announce-menu"]').trigger('click')
    await flushPromises()
    ;(document.body.querySelector('[data-testid="menu-item-view"]') as HTMLElement).click()
    await flushPromises()
    expect(w.find('[data-testid="detail"]').attributes('data-id')).toBe('a1')
    w.unmount()
  })

  it("bo'sh ro'yxat va xato holati", async () => {
    vi.mocked(parentAnnouncementsApi.list).mockResolvedValue(page([]))
    let w = mountPanel()
    await flushPromises()
    expect(w.text()).toContain("Hali e'lon yuborilmagan")
    w.unmount()
    vi.mocked(parentAnnouncementsApi.list).mockRejectedValue(new Error('x'))
    w = mountPanel()
    await flushPromises()
    expect(w.text()).toContain("E'lonlarni yuklab bo'lmadi")
    w.unmount()
  })
})
