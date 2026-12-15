import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import type { ReportPlan } from '@/api/leadReports.api'
import { __resetBodyLock } from '@/composables/useBodyLock'
import LeadTargetsModal from './LeadTargetsModal.vue'

const saveTargets = vi.hoisted(() => vi.fn())
vi.mock('@/api/leadReports.api', () => ({
  leadReportsApi: { saveTargets: (...a: unknown[]) => saveTargets(...a) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const plan: ReportPlan = {
  academicYear: { id: 'y1', name: '2027-2028' },
  rows: Array.from({ length: 12 }, (_, g) => ({
    grade: g,
    target: g === 1 ? 60 : 0,
    admitted: 0,
    contract: 0,
    open: 0,
    waitlist: 0,
    fulfilmentPercent: null,
    seats: null,
  })),
  total: { target: 60, admitted: 0, contract: 0, open: 0, waitlist: 0, fulfilmentPercent: null },
}

let w: VueWrapper
async function open() {
  w = mount(LeadTargetsModal, {
    props: { open: true, plan },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  await flushPromises()
}
const field = (g: number) =>
  document.body.querySelector(`[data-testid="target-${g}"]`) as HTMLInputElement
async function set(g: number, v: string) {
  field(g).value = v
  field(g).dispatchEvent(new Event('input', { bubbles: true }))
  await flushPromises()
}
async function save() {
  ;(document.body.querySelector('[data-testid="targets-save"]') as HTMLElement).click()
  await flushPromises()
}

beforeEach(() => {
  saveTargets.mockReset()
  saveTargets.mockResolvedValue({})
})
afterEach(() => {
  w?.unmount()
  document.body.innerHTML = ''
  __resetBodyLock()
})

describe('LeadTargetsModal', () => {
  it('12 ta sinf maydoni mavjud reja bilan to`ldiriladi, jami ko`rsatiladi', async () => {
    await open()
    expect(document.body.querySelectorAll('input[type="number"]')).toHaveLength(12)
    expect(field(1).value).toBe('60')
    expect(field(0).value).toBe('0')
    expect(document.body.textContent).toContain('2027-2028')
    expect(document.body.querySelector('[data-testid="targets-total"]')!.textContent).toContain(
      '60',
    )
  })

  it('saqlash: o`quv yili va 12 sinf yuboriladi', async () => {
    await open()
    await set(4, '25')
    await save()
    expect(saveTargets).toHaveBeenCalledTimes(1)
    const body = saveTargets.mock.calls[0]![0]
    expect(body.academicYearId).toBe('y1')
    expect(body.items).toHaveLength(12)
    expect(body.items[4]).toEqual({ grade: 4, targetCount: 25 })
    expect(body.items[1]).toEqual({ grade: 1, targetCount: 60 })
    expect(w.emitted('saved')).toHaveLength(1)
  })

  it('noto`g`ri son (bo`sh, kasr, 10 000 dan katta): so`rov ketmaydi', async () => {
    await open()
    for (const bad of ['', '2.5', '10001']) {
      await set(2, bad)
      await save()
      expect(saveTargets).not.toHaveBeenCalled()
    }
    expect(document.body.textContent).toContain('0 dan 10000 gacha')
  })
})
