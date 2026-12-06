import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import uzLatn from '@/locales/uz-Latn.json'
import ChildSheet from './ChildSheet.vue'
import PhoneInput from './PhoneInput.vue'
import ExamsView from '@/views/ExamsView.vue'
import LoginView from '@/views/LoginView.vue'
import MenuView from '@/views/MenuView.vue'
import { kids, resetKids } from '@/stores/children'
import { setToken } from '@/lib/http'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data: unknown) => json(200, { success: true, data })
const notFound = () =>
  json(404, { success: false, error: { code: 'NOT_FOUND', message: 'Topilmadi' } })

function plugins() {
  const i18n = createI18n({
    legacy: false,
    locale: 'uz-Latn',
    messages: { 'uz-Latn': uzLatn } as Record<string, typeof uzLatn>,
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      '/',
      '/login',
      '/activate',
      '/terms',
      '/exams',
      '/timetable',
      '/homeroom',
      '/add-child',
      '/profile',
      '/rating',
      '/conduct',
    ].map((path) => ({
      path,
      component: { template: '<div />' },
    })),
  })
  return { i18n, router }
}
const mountWith = (comp: object, opts: object = {}) => {
  const { i18n, router } = plugins()
  return mount(comp, { global: { plugins: [i18n, router] }, attachTo: document.body, ...opts })
}

describe('PhoneInput', () => {
  it('+998 ni tashlab, raqamlarni maskalaydi va 9 raqamdan oshirmaydi', async () => {
    const w = mountWith(PhoneInput, { props: { modelValue: '' } })
    const input = w.get('input')
    await input.setValue('+998 90 123 45 67 89')
    const emitted = w.emitted('update:modelValue')!
    expect(emitted[emitted.length - 1]).toEqual(['901234567'])
    expect((input.element as HTMLInputElement).value).toBe('90 123 45 67')
    expect(w.text()).toContain('+998')
  })
})

describe('LoginView', () => {
  beforeEach(() => resetKids())
  afterEach(() => vi.unstubAllGlobals())

  it("bo'sh forma: xato matnlari chiqadi, so'rov yuborilmaydi", async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    const w = mountWith(LoginView)
    await w.get('form').trigger('submit')
    expect(w.text()).toContain(uzLatn.val.phone)
    expect(w.text()).toContain(uzLatn.val.required)
    expect(f).not.toHaveBeenCalled()
  })

  it("noto'g'ri parol: server 401 -> tushunarli xabar", async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          json(401, { success: false, error: { code: 'UNAUTHORIZED', message: 'x' } }),
        ),
    )
    const w = mountWith(LoginView)
    await w.get('input[type=tel]').setValue('901234567')
    await w.get('input[type=password]').setValue('secret123')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain(uzLatn.err.credentials)
  })

  it('3 til tugmasi va faollashtirish havolasi bor', () => {
    const w = mountWith(LoginView)
    expect(w.findAll('button[aria-pressed]').length).toBe(3)
    expect(w.text()).toContain(uzLatn.login.withCode)
  })
})

describe("bo'lim 404 -> yashirish", () => {
  beforeEach(() => {
    resetKids()
    setToken('T')
    kids.children = [
      {
        linkId: 'L1',
        fullName: 'Ali Vali',
        className: '5-A',
        schoolName: 'Maktab',
        relation: 'father',
        hasPhoto: false,
      },
    ]
    kids.currentId = 'L1'
  })
  afterEach(() => vi.unstubAllGlobals())

  it("imtihonlar 404: xato emas, 'yoqilmagan' matni va bo'lim o'chiq deb belgilanadi", async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(notFound()))
    const w = mountWith(ExamsView)
    await flushPromises()
    expect(w.text()).toContain(uzLatn.common.sectionOff)
    expect(w.text()).not.toContain(uzLatn.err.generic)
    expect(kids.sections.exams).toBe(false)
  })

  it("menyu: 404 bergan bo'lim qatori chiqmaydi, qolganlari chiqadi", async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).includes('/exams') ? notFound() : ok({ lessons: [], homeroom: null }),
      ),
    )
    const w = mountWith(MenuView)
    await flushPromises()
    const text = w.text()
    expect(text).not.toContain(uzLatn.menu.exams)
    expect(text).toContain(uzLatn.menu.timetable)
    expect(text).toContain(uzLatn.menu.homeroom)
    expect(w.get('[data-testid="menu-profile"]').attributes('aria-label')).toBe(uzLatn.menu.profile)
  })
})

describe('farzand almashtirish', () => {
  beforeEach(() => {
    resetKids()
    setToken('T')
    kids.children = [
      {
        linkId: 'L1',
        fullName: 'Ali Vali',
        className: '5-A',
        schoolName: 'Maktab',
        relation: 'father',
        hasPhoto: false,
      },
      {
        linkId: 'L2',
        fullName: 'Sara Vali',
        className: '2-B',
        schoolName: 'Maktab',
        relation: 'father',
        hasPhoto: false,
      },
    ]
    kids.currentId = 'L1'
  })
  afterEach(() => vi.unstubAllGlobals())

  it("tanlangan farzand almashadi, bo'limlar holati tozalanadi, yangi summary so'raladi", async () => {
    const f = vi.fn().mockResolvedValue(ok({ child: kids.children[1], date: '2026-12-01' }))
    vi.stubGlobal('fetch', f)
    kids.sections.exams = false
    const w = mountWith(ChildSheet, { props: { open: true } })
    await flushPromises()
    const opts = document.body.querySelectorAll('[data-testid=child-option]')
    expect(opts.length).toBe(2)
    ;(opts[1] as HTMLElement).click()
    await flushPromises()
    expect(kids.currentId).toBe('L2')
    expect(kids.sections.exams).toBeUndefined()
    expect(String(f.mock.calls[0][0])).toContain('/parent/children/L2/summary')
    expect(w.emitted('close')).toBeTruthy()
  })
})
