import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { classesApi } from '@/api/classes.api'
import { parentAnnouncementsApi } from '@/api/parentAnnouncements.api'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { useConfirm } from '@/composables/useConfirm'
import { useAuthStore } from '@/stores/auth'
import AnnouncementComposeModal from './AnnouncementComposeModal.vue'

vi.mock('@/api/classes.api', () => ({ classesApi: { list: vi.fn() } }))
vi.mock('@/api/students.api', () => ({ studentsApi: { list: vi.fn() } }))
vi.mock('@/api/schools.api', () => ({ schoolsApi: { get: vi.fn() } }))
vi.mock('@/api/parentAnnouncements.api', () => ({
  parentAnnouncementsApi: {
    preview: vi.fn(),
    create: vi.fn(),
    uploadImage: vi.fn(),
    deleteImage: vi.fn(),
  },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const body = () => document.body

async function mountModal() {
  const w = mount(AnnouncementComposeModal, {
    props: { open: true, previewDelayMs: 400 },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  await flushPromises()
  return w
}
async function fill() {
  const t = body().querySelector('[data-testid="announce-title-input"]') as HTMLInputElement
  t.value = 'Majlis'
  t.dispatchEvent(new Event('input'))
  const b = body().querySelector('[data-testid="announce-body-input"]') as HTMLTextAreaElement
  b.value = 'Matn'
  b.dispatchEvent(new Event('input'))
  await flushPromises()
}
async function addFile(name: string) {
  const input = body().querySelector('[data-testid="image-input"]') as HTMLInputElement
  const f = new File([new Uint8Array(1)], name, { type: 'image/jpeg' })
  Object.defineProperty(input, 'files', { value: [f], configurable: true })
  input.dispatchEvent(new Event('change'))
  await flushPromises()
}
const submitBtn = () => body().querySelector('[data-testid="announce-submit"]') as HTMLButtonElement

beforeEach(() => {
  setActivePinia(createPinia())
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  useAuthStore().user = {
    id: 'u1',
    role: 'school_admin',
    permissions: ['parents.announce'],
  } as never
  vi.mocked(classesApi.list).mockResolvedValue({
    items: [],
    meta: { page: 1, limit: 100, total: 0, totalPages: 1 },
  })
  vi.mocked(parentAnnouncementsApi.preview).mockResolvedValue({
    recipients: 5,
    withTelegram: 3,
    withoutTelegram: 2,
  })
  vi.mocked(parentAnnouncementsApi.create).mockResolvedValue({} as never)
  vi.mocked(parentAnnouncementsApi.deleteImage).mockResolvedValue(undefined)
  vi.mocked(parentAnnouncementsApi.uploadImage).mockResolvedValue({
    id: 'im1',
    w: 10,
    h: 10,
    size: 2048,
    thumbUrl: '',
  })
})
afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
  __resetBodyLock()
  useConfirm().settle(false)
  vi.clearAllMocks()
})

describe('AnnouncementComposeModal: rasmlar', () => {
  it('yuklanayotganda Yuborish bloklanadi; tugagach imageIds bilan yuboriladi', async () => {
    let finish: (v: never) => void = () => {}
    vi.mocked(parentAnnouncementsApi.uploadImage).mockImplementationOnce(
      () => new Promise((res) => (finish = res as never)),
    )
    const w = await mountModal()
    await fill()
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()
    expect(submitBtn().disabled).toBe(false)
    await addFile('a.jpg')
    expect(submitBtn().disabled).toBe(true)
    expect(body().querySelector('[data-testid="images-block-hint"]')).not.toBeNull()
    finish({ id: 'im1', w: 10, h: 10, size: 2048, thumbUrl: '' } as never)
    await flushPromises()
    expect(submitBtn().disabled).toBe(false)
    expect(body().querySelector('[data-testid="tg-images"]')).not.toBeNull()
    expect(body().querySelector('[data-testid="recipients-images"]')!.textContent).toContain('1 ta')
    submitBtn().click()
    await flushPromises()
    useConfirm().settle(true)
    await flushPromises()
    expect(parentAnnouncementsApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ imageIds: ['im1'] }),
    )
    // yuborilgan rasm o'chirilmaydi
    expect(parentAnnouncementsApi.deleteImage).not.toHaveBeenCalled()
    w.unmount()
  })

  it('xato rasm turganda Yuborish bloklanadi', async () => {
    const w = await mountModal()
    await fill()
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()
    const input = body().querySelector('[data-testid="image-input"]') as HTMLInputElement
    const f = new File([new Uint8Array(1)], 'x.pdf', { type: 'application/pdf' })
    Object.defineProperty(input, 'files', { value: [f], configurable: true })
    input.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(submitBtn().disabled).toBe(true)
    w.unmount()
  })

  it('bekor qilinsa yuklangan rasmlar DELETE qilinadi; preview ga imageIds ketmaydi', async () => {
    const w = await mountModal()
    await fill()
    await addFile('a.jpg')
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()
    for (const call of vi.mocked(parentAnnouncementsApi.preview).mock.calls) {
      expect(call[0].imageIds).toBeUndefined()
    }
    ;(body().querySelector('[data-testid="announce-cancel"]') as HTMLElement).click()
    await flushPromises()
    expect(parentAnnouncementsApi.deleteImage).toHaveBeenCalledWith('im1')
    expect(w.emitted('close')).toHaveLength(1)
    w.unmount()
  })
})
