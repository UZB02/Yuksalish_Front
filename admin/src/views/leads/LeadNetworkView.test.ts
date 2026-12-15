import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import { useSchoolContextStore } from '@/stores/school-context'
import LeadNetworkView from './LeadNetworkView.vue'

const network = vi.hoisted(() => vi.fn())
vi.mock('@/api/leadReports.api', () => ({
  leadReportsApi: { network: (...a: unknown[]) => network(...a) },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const nb = (s: string) => s.replace(/\u00a0/g, ' ')

const on = {
  schoolId: 's1',
  name: 'Yuksalish 1-maktab',
  leadsEnabled: true,
  academicYear: '2027-2028',
  leads: 214,
  won: 60,
  conversionPercent: 28,
  targetTotal: 98,
  admittedTotal: 60,
  fulfilmentPercent: 61.2,
  cost: 12_700_000,
  costPerStudent: 211_667,
}
const off = {
  schoolId: 's3',
  name: 'Yuksalish 3-filial',
  leadsEnabled: false,
  academicYear: null,
  leads: null,
  won: null,
  conversionPercent: null,
  targetTotal: null,
  admittedTotal: null,
  fulfilmentPercent: null,
  cost: null,
  costPerStudent: null,
}
const data = () => ({
  period: { from: '2026-09-17', to: '2026-12-15' },
  schools: [on, off],
  total: {
    leads: 214,
    won: 60,
    conversionPercent: 28,
    targetTotal: 98,
    admittedTotal: 60,
    fulfilmentPercent: 61.2,
    cost: 12_700_000,
    costPerStudent: 211_667,
  },
})

let w: VueWrapper
async function mountView() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const stub = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/leads/network', name: 'lead-report-network', component: LeadNetworkView },
      { path: '/leads/report', name: 'lead-report', component: stub },
    ],
  })
  await router.push('/leads/network')
  w = mount({ template: '<RouterView />' }, { global: { plugins: [pinia, i18n, router] } })
  await flushPromises()
  return router
}

beforeEach(() => {
  localStorage.clear()
  network.mockReset()
  network.mockResolvedValue(data())
})
afterEach(() => w?.unmount())

describe('LeadNetworkView', () => {
  it('maktablar jadvali, jami qatori va 90 kunlik davr', async () => {
    await mountView()
    expect(network).toHaveBeenCalledTimes(1)
    const p = network.mock.calls[0]![0] as { from: string; to: string }
    expect((Date.parse(p.to) - Date.parse(p.from)) / 86_400_000).toBe(89)
    const row = nb(w.find('[data-testid="network-row-s1"]').text())
    expect(row).toContain('214')
    expect(row).toContain('60 / 98')
    expect(row).toContain('12 700 000')
    expect(nb(w.find('[data-testid="network-total"]').text())).toContain('12 700 000')
  })

  it('qabul o`chiq maktab: "o`chiq" belgisi, raqamlar o`rniga tire, bosilmaydi', async () => {
    const router = await mountView()
    const row = w.find('[data-testid="network-row-s3"]')
    expect(row.find('[data-testid="network-off"]').text()).toBe("o'chiq")
    expect(row.text()).toContain('—')
    expect(row.find('button').exists()).toBe(false)
    await row.trigger('click')
    expect(useSchoolContextStore().schoolId).toBeNull()
    expect(router.currentRoute.value.name).toBe('lead-report-network')
  })

  it('maktab nomi bosilsa: maktab tanlanadi va hisobotga o`tiladi', async () => {
    const router = await mountView()
    await w.find('[data-testid="network-row-s1"] button').trigger('click')
    await flushPromises()
    expect(useSchoolContextStore().schoolId).toBe('s1')
    expect(router.currentRoute.value.name).toBe('lead-report')
  })

  it('davr almashganda qayta so`raladi', async () => {
    await mountView()
    await w.find('[data-testid="period-select"]').setValue('30')
    await flushPromises()
    expect(network).toHaveBeenCalledTimes(2)
    const p = network.mock.calls[1]![0] as { from: string; to: string }
    expect((Date.parse(p.to) - Date.parse(p.from)) / 86_400_000).toBe(29)
  })

  it('o`quv yili davri taklif qilinmaydi (maktablar yillari boshqa)', async () => {
    await mountView()
    const opts = w.findAll('[data-testid="period-select"] option').map((o) => o.attributes('value'))
    expect(opts).toEqual(['30', '90', 'custom'])
  })

  it('bo`sh va xato holatlar', async () => {
    network.mockResolvedValueOnce({ ...data(), schools: [] })
    await mountView()
    expect(w.find('[data-testid="network-empty"]').exists()).toBe(true)
    w.unmount()
    network.mockRejectedValueOnce(new Error('x'))
    await mountView()
    expect(w.find('[data-testid="network-error"]').exists()).toBe(true)
  })
})
