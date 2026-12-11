import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import { parentAnnouncementsApi } from '@/api/parentAnnouncements.api'
import AnnouncementImagePicker, { type ReadyImage } from './AnnouncementImagePicker.vue'

vi.mock('@/api/parentAnnouncements.api', () => ({
  parentAnnouncementsApi: { uploadImage: vi.fn(), deleteImage: vi.fn() },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
let seq = 0

function makeFile(name: string, type: string, size = 1000): File {
  const f = new File([new Uint8Array(1)], name, { type })
  Object.defineProperty(f, 'size', { value: size })
  return f
}

function mountPicker() {
  const updates: ReadyImage[][] = []
  const states: { busy: boolean; hasError: boolean }[] = []
  const w = mount(AnnouncementImagePicker, {
    global: { plugins: [i18n] },
    attachTo: document.body,
    props: {
      'onUpdate:modelValue': (v: ReadyImage[]) => updates.push(v),
      onState: (s: { busy: boolean; hasError: boolean }) => states.push(s),
    },
  })
  return { w, updates, states }
}

async function pick(w: ReturnType<typeof mountPicker>['w'], files: File[]) {
  const input = w.get('[data-testid="image-input"]')
  Object.defineProperty(input.element, 'files', { value: files, configurable: true })
  await input.trigger('change')
  await flushPromises()
}

beforeEach(() => {
  seq = 0
  vi.mocked(parentAnnouncementsApi.uploadImage).mockImplementation(async () => {
    seq++
    return { id: `img${seq}`, w: 800, h: 600, size: 1000, thumbUrl: '' }
  })
  vi.mocked(parentAnnouncementsApi.deleteImage).mockResolvedValue(undefined)
})
afterEach(() => {
  vi.clearAllMocks()
  document.body.innerHTML = ''
})

describe('AnnouncementImagePicker', () => {
  it('rasmlar ketma-ket yuklanadi va ready tartibda chiqadi', async () => {
    const { w, updates } = mountPicker()
    await pick(w, [makeFile('a.jpg', 'image/jpeg'), makeFile('b.png', 'image/png')])
    expect(parentAnnouncementsApi.uploadImage).toHaveBeenCalledTimes(2)
    expect(updates.at(-1)!.map((i) => i.id)).toEqual(['img1', 'img2'])
    expect(w.findAll('[data-testid="image-tile-ready"]')).toHaveLength(2)
  })

  it('noto`g`ri tur va katta fayl yuklanmaydi, xato plitkasi chiqadi', async () => {
    const { w, states } = mountPicker()
    await pick(w, [
      makeFile('dastur.pdf', 'application/pdf'),
      makeFile('katta.jpg', 'image/jpeg', 11 * 1024 * 1024),
    ])
    expect(parentAnnouncementsApi.uploadImage).not.toHaveBeenCalled()
    const errs = w.findAll('[data-testid="image-error"]')
    expect(errs).toHaveLength(2)
    expect(errs[0]!.text()).toContain('dastur.pdf')
    expect(states.at(-1)).toEqual({ busy: false, hasError: true })
    // xato plitkasi ✕ bilan olib tashlanadi, serverga DELETE ketmaydi
    await w.get('[data-testid="image-remove"]').trigger('click')
    await w.get('[data-testid="image-remove"]').trigger('click')
    expect(states.at(-1)).toEqual({ busy: false, hasError: false })
    expect(parentAnnouncementsApi.deleteImage).not.toHaveBeenCalled()
  })

  it('server xatosi (429) tushunarli xabar bilan', async () => {
    vi.mocked(parentAnnouncementsApi.uploadImage).mockRejectedValueOnce(
      new ApiError('RATE_LIMITED', 'x', 429),
    )
    const { w } = mountPicker()
    await pick(w, [makeFile('a.jpg', 'image/jpeg')])
    expect(w.get('[data-testid="image-error"]').text()).toContain('limiti')
  })

  it('yuklanayotganda busy=true, tugagach false', async () => {
    let finish: (v: never) => void = () => {}
    vi.mocked(parentAnnouncementsApi.uploadImage).mockImplementationOnce(
      () => new Promise((res) => (finish = res as never)),
    )
    const { w, states } = mountPicker()
    await pick(w, [makeFile('a.jpg', 'image/jpeg')])
    expect(states.at(-1)!.busy).toBe(true)
    finish({ id: 'x1', w: 1, h: 1, size: 1, thumbUrl: '' } as never)
    await flushPromises()
    expect(states.at(-1)!.busy).toBe(false)
  })

  it('11-rasm qo`shilmaydi', async () => {
    const { w, updates } = mountPicker()
    await pick(
      w,
      Array.from({ length: 11 }, (_, i) => makeFile(`f${i}.jpg`, 'image/jpeg')),
    )
    expect(updates.at(-1)).toHaveLength(10)
    expect(w.find('[data-testid="image-notice"]').exists()).toBe(true)
    expect(w.find('[data-testid="image-add"]').exists()).toBe(false)
  })

  it('olib tashlash DELETE chaqiradi', async () => {
    const { w, updates } = mountPicker()
    await pick(w, [makeFile('a.jpg', 'image/jpeg')])
    await w.get('[data-testid="image-remove"]').trigger('click')
    expect(parentAnnouncementsApi.deleteImage).toHaveBeenCalledWith('img1')
    expect(updates.at(-1)).toEqual([])
  })

  it('tartibni o`zgartirish', async () => {
    const { w, updates } = mountPicker()
    await pick(w, [makeFile('a.jpg', 'image/jpeg'), makeFile('b.jpg', 'image/jpeg')])
    await w.findAll('[data-testid="image-left"]')[1]!.trigger('click')
    expect(updates.at(-1)!.map((i) => i.id)).toEqual(['img2', 'img1'])
    await w.findAll('[data-testid="image-right"]')[0]!.trigger('click')
    expect(updates.at(-1)!.map((i) => i.id)).toEqual(['img1', 'img2'])
  })

  it('discard() yuklangan rasmlarni o`chiradi, reset() o`chirmaydi', async () => {
    const { w } = mountPicker()
    await pick(w, [makeFile('a.jpg', 'image/jpeg'), makeFile('b.jpg', 'image/jpeg')])
    const vm = w.vm as unknown as { discard: () => Promise<void>; reset: () => void }
    vm.reset()
    expect(parentAnnouncementsApi.deleteImage).not.toHaveBeenCalled()
    await pick(w, [makeFile('c.jpg', 'image/jpeg')])
    await vm.discard()
    expect(parentAnnouncementsApi.deleteImage).toHaveBeenCalledTimes(1)
    expect(parentAnnouncementsApi.deleteImage).toHaveBeenCalledWith('img3')
    expect(w.findAll('[data-testid="image-tile-ready"]')).toHaveLength(0)
  })
})
