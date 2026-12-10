import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { parentAnnouncementsApi } from '@/api/parentAnnouncements.api'
import type { Announcement } from '@/api/types'
import { __resetBodyLock } from '@/composables/useBodyLock'
import AnnouncementDetailModal from './AnnouncementDetailModal.vue'

vi.mock('@/api/parentAnnouncements.api', () => ({
  parentAnnouncementsApi: { get: vi.fn(), recipients: vi.fn() },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const ann = (over: Partial<Announcement> = {}): Announcement => ({
  id: 'a1',
  title: 'Majlis',
  body: '<b>qator 1</b>\nqator 2',
  importance: 'normal',
  status: 'sent',
  audience: { type: 'classes', classes: [{ id: 'c1', name: '7-A' }], studentCount: null },
  authorRole: 'teacher',
  authorName: 'N. Usmonova',
  expiresAt: null,
  withdrawnAt: null,
  createdAt: '2026-12-08T09:00:00.000Z',
  stats: {
    recipients: 27,
    tgQueued: 0,
    tgSent: 24,
    tgFailed: 1,
    noTelegram: 2,
    read: 25,
    acknowledged: 21,
  },
  ...over,
})

beforeEach(() => {
  vi.mocked(parentAnnouncementsApi.get).mockResolvedValue(ann())
  vi.mocked(parentAnnouncementsApi.recipients).mockResolvedValue({
    items: [
      {
        parentName: 'Karimova D.',
        children: [{ fullName: 'Valiyev Ali', className: '7-A' }],
        tg: 'sent',
        readAt: '2026-12-08T10:00:00.000Z',
        ackAt: null,
      },
    ],
    meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
  })
})
afterEach(() => {
  document.body.innerHTML = ''
  __resetBodyLock()
  vi.clearAllMocks()
})

const mountIt = () =>
  mount(AnnouncementDetailModal, {
    props: { announcementId: 'a1' },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })

describe('AnnouncementDetailModal', () => {
  it('statistika, oluvchilar jadvali; matn HTML sifatida emas (XSS)', async () => {
    const w = mountIt()
    await flushPromises()
    const text = document.body.textContent ?? ''
    expect(text).toContain('Majlis')
    expect(text).toContain('Karimova D.')
    expect(text).toContain('Valiyev Ali')
    expect(text).toContain('Yetdi')
    expect(document.body.querySelector('[data-testid="detail-statRead"]')!.textContent).toContain(
      '25',
    )
    const bodyEl = document.body.querySelector('[data-testid="detail-body"]')!
    expect(bodyEl.querySelector('b')).toBeNull()
    expect(bodyEl.textContent).toContain('<b>qator 1</b>')
    w.unmount()
  })

  it("filtr o'zgarsa oluvchilar shu filtr bilan qayta yuklanadi", async () => {
    const w = mountIt()
    await flushPromises()
    ;(
      document.body.querySelector('[data-testid="recipients-filter-unread"]') as HTMLElement
    ).click()
    await flushPromises()
    expect(parentAnnouncementsApi.recipients).toHaveBeenLastCalledWith(
      'a1',
      expect.objectContaining({ filter: 'unread', page: 1 }),
    )
    w.unmount()
  })

  it("'Qaytarib olish' tugmasi e'lonni chiqaradi; qaytarib olingan e'londa tugma yo'q", async () => {
    const w = mountIt()
    await flushPromises()
    ;(document.body.querySelector('[data-testid="detail-withdraw"]') as HTMLElement).click()
    expect(w.emitted('withdraw')?.[0]?.[0]).toMatchObject({ id: 'a1' })
    w.unmount()

    vi.mocked(parentAnnouncementsApi.get).mockResolvedValue(ann({ status: 'withdrawn' }))
    const w2 = mountIt()
    await flushPromises()
    expect(document.body.querySelector('[data-testid="detail-withdraw"]')).toBeNull()
    w2.unmount()
  })
})
