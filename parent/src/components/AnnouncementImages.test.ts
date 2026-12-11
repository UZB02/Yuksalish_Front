import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import uzLatn from '@/locales/uz-Latn.json'
import type { AnnouncementImage } from '@/lib/types'
import AnnouncementGallery from './AnnouncementGallery.vue'
import AnnouncementLightbox from './AnnouncementLightbox.vue'

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz: uzLatn } })
const imgs = (n: number): AnnouncementImage[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `i${i + 1}`,
    w: 1200,
    h: 800,
    url: `/api/v1/parent/announcements/a1/images/i${i + 1}?v=full&sig=x`,
    thumbUrl: `/api/v1/parent/announcements/a1/images/i${i + 1}?v=thumb&sig=x`,
  }))

afterEach(() => {
  document.body.innerHTML = ''
  document.body.style.overflow = ''
  vi.restoreAllMocks()
})

describe('AnnouncementGallery', () => {
  const mountG = (n: number) =>
    mount(AnnouncementGallery, {
      props: { images: imgs(n), title: 'Bayram' },
      global: { plugins: [i18n] },
      attachTo: document.body,
    })

  it('1, 2, 3 rasm: plitkalar soni; 1 rasmda to`liq URL, ko`pda eskiz', () => {
    expect(mountG(1).findAll('[data-testid="gallery-tile"]')).toHaveLength(1)
    expect(mountG(1).get('img').attributes('src')).toContain('v=full')
    expect(mountG(2).findAll('[data-testid="gallery-tile"]')).toHaveLength(2)
    const w3 = mountG(3)
    expect(w3.findAll('[data-testid="gallery-tile"]')).toHaveLength(3)
    expect(w3.get('img').attributes('src')).toContain('v=thumb')
    expect(w3.find('[data-testid="gallery-more"]').exists()).toBe(false)
  })

  it('5 rasm: 3 ta plitka, oxirgisida +2; rasmlar width/height va lazy bilan', () => {
    const w = mountG(5)
    expect(w.findAll('[data-testid="gallery-tile"]')).toHaveLength(3)
    expect(w.get('[data-testid="gallery-more"]').text()).toBe('+2')
    const img = w.get('img')
    expect(img.attributes('loading')).toBe('lazy')
    expect(img.attributes('width')).toBe('1200')
  })

  it('bosilganda lightbox shu rasmdan ochiladi; Esc yopadi', async () => {
    const w = mountG(4)
    await w.findAll('[data-testid="gallery-tile"]')[1]!.trigger('click')
    expect(document.body.querySelector('[data-testid="lb-counter"]')!.textContent!.trim()).toBe(
      '2 / 4',
    )
    document.body
      .querySelector('[data-testid="lightbox"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()
    expect(document.body.querySelector('[data-testid="lightbox"]')).toBeNull()
  })

  it('rasm xatosi: expired bir marta emit qilinadi', async () => {
    const w = mountG(2)
    await w.get('img').trigger('error')
    expect(w.emitted('expired')).toHaveLength(1)
  })
})

describe('AnnouncementLightbox', () => {
  let index = 0
  const mountL = (n = 3) => {
    index = 0
    return mount(AnnouncementLightbox, {
      props: {
        images: imgs(n),
        index,
        title: 'Yangi yil',
        'onUpdate:index': (v: number) => {
          index = v
          void w.setProps({ index: v })
        },
      },
      global: { plugins: [i18n] },
      attachTo: document.body,
    })
  }
  let w: ReturnType<typeof mountL>
  const q = (s: string) => document.body.querySelector(s) as HTMLElement | null

  beforeEach(() => {
    w = mountL()
  })

  it('chap/o`ng tugmalar va chegaralar', async () => {
    expect(q('[data-testid="lb-prev"]')).toBeNull()
    q('[data-testid="lb-next"]')!.click()
    await flushPromises()
    expect(index).toBe(1)
    expect(q('[data-testid="lb-counter"]')!.textContent!.trim()).toBe('2 / 3')
    q('[data-testid="lb-next"]')!.click()
    await flushPromises()
    expect(q('[data-testid="lb-next"]')).toBeNull()
    expect(q('[data-testid="lb-prev"]')).not.toBeNull()
  })

  it('klaviatura strelkalari', async () => {
    const root = q('[data-testid="lightbox"]')!
    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    await flushPromises()
    expect(index).toBe(1)
    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    await flushPromises()
    expect(index).toBe(0)
    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    await flushPromises()
    expect(index).toBe(0)
  })

  it('swipe: chapga surish keyingi rasmga', async () => {
    const root = q('[data-testid="lightbox"]')!
    const touch = (type: string, x: number) => {
      const e = new Event(type, { bubbles: true }) as Event & { changedTouches: unknown }
      e.changedTouches = [{ clientX: x, clientY: 100 }]
      root.dispatchEvent(e)
    }
    touch('touchstart', 300)
    touch('touchend', 200)
    await flushPromises()
    expect(index).toBe(1)
    // qisqa surish hisobga olinmaydi
    touch('touchstart', 200)
    touch('touchend', 180)
    await flushPromises()
    expect(index).toBe(1)
  })

  it('Saqlash: fetch -> a[download] xavfsiz nom bilan', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Blob(['x']), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    let name = ''
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      name = this.download
    })
    q('[data-testid="lb-save"]')!.click()
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/images/i1?v=full'))
    expect(name).toBe('yangi-yil-1.jpg')
    vi.unstubAllGlobals()
  })

  it('Saqlash xatosi: xabar va expired', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 404 })))
    q('[data-testid="lb-save"]')!.click()
    await flushPromises()
    expect(document.body.textContent).toContain("saqlab bo'lmadi")
    expect(w.emitted('expired')).toHaveLength(1)
    vi.unstubAllGlobals()
  })

  it('ochilganda body scroll bloklanadi, yopilganda tiklanadi', () => {
    expect(document.body.style.overflow).toBe('hidden')
    w.unmount()
    expect(document.body.style.overflow).toBe('')
  })
})
