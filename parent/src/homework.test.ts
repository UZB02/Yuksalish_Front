import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import uzLatn from '@/locales/uz-Latn.json'
import uzCyrl from '@/locales/uz-Cyrl.json'
import ru from '@/locales/ru.json'
import { addDays, mondayOf, todayTashkent } from '@/lib/dates'
import { setToken } from '@/lib/http'
import type { HomeworkItem, Summary } from '@/lib/types'
import { applySummary, kids, resetKids } from '@/stores/children'
import HomeView from '@/views/HomeView.vue'
import HomeworkView from '@/views/HomeworkView.vue'
import MenuView from '@/views/MenuView.vue'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data: unknown) => json(200, { success: true, data })
const fail = (status: number) =>
  json(status, { success: false, error: { code: 'X', message: 'x' } })

const today = todayTashkent()
const tomorrow = addDays(today, 1)
const H = (over: Partial<HomeworkItem> = {}): HomeworkItem => ({
  id: 'h1',
  subject: { id: 's1', name: 'Matematika' },
  lessonDate: today,
  dueDate: tomorrow,
  text: '214-218 <b>mashq</b>',
  edited: false,
  attachments: [],
  ...over,
})

let fetchMock: ReturnType<typeof vi.fn>
const urls = () => fetchMock.mock.calls.map((c) => String(c[0]))

async function mountAt(comp: object) {
  const i18n = createI18n({
    legacy: false,
    locale: 'uz-Latn',
    messages: { 'uz-Latn': uzLatn } as Record<string, typeof uzLatn>,
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/homework', '/menu'].map((p) => ({
      path: p,
      component: { template: '<div />' },
    })),
  })
  void router.push('/')
  await router.isReady()
  const w = mount(comp, { global: { plugins: [i18n, router], stubs: { teleport: true } } })
  await flushPromises()
  return w
}

const summary = (homework?: Summary['homework']): Summary => ({
  child: {
    linkId: 'l1',
    fullName: 'Ali',
    className: '7-A',
    schoolName: 'Maktab',
    relation: 'father',
    hasPhoto: false,
  },
  date: today,
  ...(homework === undefined ? {} : { homework }),
})

beforeEach(() => {
  setToken('tok')
  resetKids()
  kids.currentId = 'l1'
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('HomeworkView', () => {
  it("muddat bo'yicha guruhlar, fan filtri, matn HTML emas", async () => {
    fetchMock.mockImplementation(async () =>
      ok({
        from: today,
        to: today,
        items: [
          H(),
          H({
            id: 'h2',
            subject: { id: 's2', name: 'Ingliz tili' },
            teacherName: 'Aliyeva M.',
            edited: true,
            dueDate: addDays(tomorrow, 1),
            attachments: [
              { id: 'a1', kind: 'pdf', name: 'words.pdf', size: 348160, url: '/api/v1/f' },
              {
                id: 'a2',
                kind: 'image',
                name: 'x.jpg',
                size: 1,
                url: '/api/v1/i',
                thumbUrl: '/api/v1/t',
              },
            ],
          }),
        ],
      }),
    )
    const w = await mountAt(HomeworkView)
    const monday = mondayOf(tomorrow)
    expect(urls()[0]).toContain(
      `/parent/children/l1/homework?from=${monday}&to=${addDays(monday, 6)}`,
    )
    expect(w.findAll('[data-testid="hw-day"]')).toHaveLength(2)
    expect(w.text()).toContain('Ertaga ·')
    expect(w.text()).toContain('<b>mashq</b>')
    expect(w.text()).toContain('Aliyeva M.')
    expect(w.text()).toContain("o'zgartirildi")
    expect(w.get('[data-testid="hw-pdf"]').text()).toContain('340 KB')
    await w.get('[data-testid="hw-image"]').trigger('click')
    expect(w.find('[data-testid="lightbox"]').exists()).toBe(true)
    await w.get('[data-testid="hw-subject-s2"]').trigger('click')
    expect(w.findAll('[data-testid="hw-item"]')).toHaveLength(1)
  })

  it('hafta almashtirish qayta yuklaydi', async () => {
    fetchMock.mockImplementation(async () => ok({ from: today, to: today, items: [] }))
    const w = await mountAt(HomeworkView)
    expect(w.text()).toContain("Bu haftada uy vazifasi yo'q.")
    await w.get('[data-testid="hw-prev"]').trigger('click')
    await flushPromises()
    expect(urls().at(-1)).toContain(`from=${addDays(mondayOf(tomorrow), -7)}`)
  })

  it("404: bo'lim yopiq va menyudan yashiriladi", async () => {
    fetchMock.mockImplementation(async () => fail(404))
    const w = await mountAt(HomeworkView)
    expect(w.text()).toContain('yoqilmagan')
    expect(kids.sections.homework).toBe(false)
  })
})

describe('bayroq', () => {
  it("kalit yo'q: bo'lim o'chiq; null: yoqiq, lekin karta yo'q", () => {
    applySummary(summary())
    expect(kids.sections.homework).toBe(false)
    applySummary(summary(null))
    expect(kids.sections.homework).toBe(true)
  })

  it('menyu bandi faqat yoqilganda', async () => {
    fetchMock.mockImplementation(async () => ok({}))
    expect((await mountAt(MenuView)).find('a[href="/homework"]').exists()).toBe(false)
    applySummary(summary(null))
    expect((await mountAt(MenuView)).find('a[href="/homework"]').exists()).toBe(true)
  })

  it('bosh sahifa kartasi: ertangi vazifalar matni bilan', async () => {
    const s = summary({ date: tomorrow, count: 1, subjects: ['Matematika'] })
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('/homework')
        ? ok({ from: tomorrow, to: tomorrow, items: [H()] })
        : url.includes('/summary')
          ? ok(s)
          : ok([]),
    )
    kids.summary = s
    const w = await mountAt(HomeView)
    const card = w.get('[data-testid="home-homework"]')
    expect(card.text()).toContain('1 fan')
    expect(card.text()).toContain('214-218')
    expect(urls()).toEqual(
      expect.arrayContaining([expect.stringContaining(`from=${tomorrow}&to=${tomorrow}`)]),
    )
  })

  it.each([
    ["o'chiq", summary()],
    ['vazifa yo`q', summary({ date: tomorrow, count: 0, subjects: [] })],
  ])('bosh sahifada karta chiqmaydi: %s', async (_n, s) => {
    fetchMock.mockImplementation(async (url: string) => (url.includes('/summary') ? ok(s) : ok([])))
    kids.summary = s
    const w = await mountAt(HomeView)
    expect(w.find('[data-testid="home-homework"]').exists()).toBe(false)
  })
})

describe('i18n', () => {
  const keys = (o: object, p = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`],
    )
  it('uch tilda kalitlar bir xil', () => {
    for (const other of [uzCyrl, ru]) {
      expect(keys(other.homework).sort()).toEqual(keys(uzLatn.homework).sort())
      expect(keys(other.notify).sort()).toEqual(keys(uzLatn.notify).sort())
    }
  })
})
