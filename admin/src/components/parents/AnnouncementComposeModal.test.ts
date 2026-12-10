import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import { classesApi } from '@/api/classes.api'
import { parentAnnouncementsApi } from '@/api/parentAnnouncements.api'
import type { Role } from '@/api/types'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { useConfirm } from '@/composables/useConfirm'
import { useAuthStore } from '@/stores/auth'
import AnnouncementComposeModal from './AnnouncementComposeModal.vue'

vi.mock('@/api/classes.api', () => ({ classesApi: { list: vi.fn() } }))
vi.mock('@/api/students.api', () => ({ studentsApi: { list: vi.fn() } }))
vi.mock('@/api/schools.api', () => ({ schoolsApi: { get: vi.fn() } }))
vi.mock('@/api/parentAnnouncements.api', () => ({
  parentAnnouncementsApi: { preview: vi.fn(), create: vi.fn() },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const classes = [
  { id: 'c1', name: '7-A', homeroomTeacherId: 'u1', isArchived: false },
  { id: 'c2', name: '8-B', homeroomTeacherId: 'u9', isArchived: false },
]

function loginAs(role: Role, permissions: string[]) {
  useAuthStore().user = { id: 'u1', role, permissions } as never
}
async function mountModal() {
  const w = mount(AnnouncementComposeModal, {
    props: { open: true, previewDelayMs: 400 },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  await flushPromises()
  return w
}
const body = () => document.body

beforeEach(() => {
  setActivePinia(createPinia())
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  vi.mocked(classesApi.list).mockResolvedValue({
    items: classes as never,
    meta: { page: 1, limit: 100, total: 2, totalPages: 1 },
  })
  vi.mocked(parentAnnouncementsApi.preview).mockResolvedValue({
    recipients: 81,
    withTelegram: 68,
    withoutTelegram: 13,
  })
  vi.mocked(parentAnnouncementsApi.create).mockResolvedValue({} as never)
})
afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
  __resetBodyLock()
  useConfirm().settle(false)
  vi.clearAllMocks()
})

async function fill(title = 'Majlis', text = 'Hurmatli ota-onalar') {
  const t = body().querySelector('[data-testid="announce-title-input"]') as HTMLInputElement
  t.value = title
  t.dispatchEvent(new Event('input'))
  const b = body().querySelector('[data-testid="announce-body-input"]') as HTMLTextAreaElement
  b.value = text
  b.dispatchEvent(new Event('input'))
  await flushPromises()
}
const click = async (sel: string) => {
  ;(body().querySelector(sel) as HTMLElement).click()
  await flushPromises()
}

describe('AnnouncementComposeModal', () => {
  it("maktab admini: 'Butun maktab' segmenti bor va birinchi tanlangan", async () => {
    loginAs('school_admin', ['parents.announce'])
    const w = await mountModal()
    expect(body().querySelector('[data-testid="audience-school"]')).not.toBeNull()
    expect(
      body().querySelector('[data-testid="audience-school"]')!.getAttribute('aria-checked'),
    ).toBe('true')
    w.unmount()
  })

  it("sinf rahbari: 'Butun maktab' yo'q, faqat o'z sinfi oldindan tanlangan", async () => {
    loginAs('teacher', ['parents.announce.class'])
    const w = await mountModal()
    expect(body().querySelector('[data-testid="audience-school"]')).toBeNull()
    expect(
      body().querySelector('[data-testid="audience-classes"]')!.getAttribute('aria-checked'),
    ).toBe('true')
    // faqat o'z sinfi (7-A) tanlangan, boshqa sinf (8-B) taklif qilinmaydi
    expect(body().textContent).toContain('7-A')
    expect(body().textContent).not.toContain('8-B')
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()
    expect(parentAnnouncementsApi.preview).toHaveBeenCalledWith(
      expect.objectContaining({ audience: { type: 'classes', classIds: ['c1'] } }),
    )
    w.unmount()
  })

  it("sinf rahbarida sinf bo'lmasa: ogohlantirish va yuborish o'chiq", async () => {
    loginAs('teacher', ['parents.announce.class'])
    vi.mocked(classesApi.list).mockResolvedValue({
      items: [classes[1]] as never,
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    })
    const w = await mountModal()
    expect(body().querySelector('[data-testid="no-own-classes"]')).not.toBeNull()
    expect(
      (body().querySelector('[data-testid="announce-submit"]') as HTMLButtonElement).disabled,
    ).toBe(true)
    w.unmount()
  })

  it("oluvchilar soni debounce bilan bitta so'rov, preview=true faqat soni ko'rsatiladi", async () => {
    loginAs('school_admin', ['parents.announce'])
    const w = await mountModal()
    await click('[data-testid="audience-school"]')
    await click('[data-testid="importance-important"]')
    await click('[data-testid="importance-normal"]')
    expect(parentAnnouncementsApi.preview).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()
    expect(parentAnnouncementsApi.preview).toHaveBeenCalledTimes(1)
    expect(body().querySelector('[data-testid="recipients-count"]')!.textContent).toContain(
      '81 ota-onaga boradi',
    )
    expect(body().querySelector('[data-testid="recipients-split"]')!.textContent).toContain('68')
    w.unmount()
  })

  it("matn sanagichi va Telegram ko'rinishi (muhim)", async () => {
    loginAs('school_admin', ['parents.announce'])
    const w = await mountModal()
    await fill('Majlis', 'Salom')
    expect(body().querySelector('[data-testid="body-counter"]')!.textContent).toContain('5 / 2000')
    expect(body().querySelector('[data-testid="body-counter"]')!.textContent).toContain(
      'tarjima qilinmaydi',
    )
    await click('[data-testid="importance-important"]')
    expect(body().querySelector('[data-testid="tg-preview"]')!.textContent).toContain("MUHIM E'LON")
    w.unmount()
  })

  it("Yuborish: tasdiqlash oynasi 'N ota-onaga'; rad etilsa yuborilmaydi, tasdiqlansa yuboriladi", async () => {
    loginAs('school_admin', ['parents.announce'])
    const w = await mountModal()
    await fill()
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()
    await click('[data-testid="announce-submit"]')
    expect(useConfirm().state.open).toBe(true)
    expect(useConfirm().state.options.title).toBe('81 ota-onaga yuborilsinmi?')
    expect(useConfirm().state.options.message).toContain('tahrirlab bo')
    useConfirm().settle(false)
    await flushPromises()
    expect(parentAnnouncementsApi.create).not.toHaveBeenCalled()

    await click('[data-testid="announce-submit"]')
    useConfirm().settle(true)
    await flushPromises()
    expect(parentAnnouncementsApi.create).toHaveBeenCalledWith({
      title: 'Majlis',
      body: 'Hurmatli ota-onalar',
      importance: 'normal',
      expiresAt: null,
      audience: { type: 'school' },
    })
    expect(w.emitted('created')).toHaveLength(1)
    w.unmount()
  })

  it("sarlavha/matn bo'sh bo'lsa tasdiq so'ralmaydi, xato ko'rsatiladi", async () => {
    loginAs('school_admin', ['parents.announce'])
    const w = await mountModal()
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()
    await click('[data-testid="announce-submit"]')
    expect(useConfirm().state.open).toBe(false)
    expect(body().textContent).toContain('Sarlavha kiriting')
    expect(body().textContent).toContain('Matn kiriting')
    w.unmount()
  })

  it("429: kunlik limit xabari aniq ko'rsatiladi", async () => {
    loginAs('school_admin', ['parents.announce'])
    vi.mocked(parentAnnouncementsApi.create).mockRejectedValue(
      new ApiError('RATE_LIMITED', "Bir kunda ko'pi bilan 10 ta e'lon yuborish mumkin", 429),
    )
    const w = await mountModal()
    await fill()
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()
    await click('[data-testid="announce-submit"]')
    useConfirm().settle(true)
    await flushPromises()
    expect(body().querySelector('[data-testid="submit-error"]')!.textContent).toContain(
      "Bir kunda ko'pi bilan 10 ta e'lon",
    )
    expect(w.emitted('created')).toBeUndefined()
    w.unmount()
  })

  it('400: serverning aniq sababi ko`rsatiladi', async () => {
    loginAs('school_admin', ['parents.announce'])
    vi.mocked(parentAnnouncementsApi.create).mockRejectedValue(
      new ApiError('VALIDATION_ERROR', 'x', 400, [
        { path: 'expiresAt', message: "Amal qilish muddati kelajakda bo'lishi kerak" },
      ]),
    )
    const w = await mountModal()
    await fill()
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()
    await click('[data-testid="announce-submit"]')
    useConfirm().settle(true)
    await flushPromises()
    expect(body().querySelector('[data-testid="submit-error"]')!.textContent).toContain(
      'muddati kelajakda',
    )
    w.unmount()
  })

  it("oluvchi 0 bo'lsa yuborish o'chiq", async () => {
    loginAs('school_admin', ['parents.announce'])
    vi.mocked(parentAnnouncementsApi.preview).mockResolvedValue({
      recipients: 0,
      withTelegram: 0,
      withoutTelegram: 0,
    })
    const w = await mountModal()
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()
    expect(body().querySelector('[data-testid="recipients-none"]')).not.toBeNull()
    expect(
      (body().querySelector('[data-testid="announce-submit"]') as HTMLButtonElement).disabled,
    ).toBe(true)
    w.unmount()
  })
})
