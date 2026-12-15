import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import LeadDocumentsCard from './LeadDocumentsCard.vue'

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const defs = [
  { key: 'a', title: 'Guvohnoma', required: true },
  { key: 'b', title: 'Tabel', required: false },
  { key: 'c', title: 'Pasport', required: false },
]
const mountCard = (canManage = true) =>
  mount(LeadDocumentsCard, {
    props: {
      defs,
      docs: [
        { key: 'a', status: 'received' as const, by: null, at: null },
        { key: 'c', status: 'not_needed' as const, by: null, at: null },
      ],
      canManage,
      busyKey: null,
    },
    global: { plugins: [i18n] },
  })

describe('LeadDocumentsCard', () => {
  it('n/m: "kerak emas" jamidan chiqariladi, holatlar ko`rsatiladi', () => {
    const w = mountCard()
    expect(w.get('[data-testid="docs-count"]').text()).toBe('1 / 2')
    expect(w.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('50')
    expect((w.get('[data-testid="doc-a"]').element as HTMLSelectElement).value).toBe('received')
    expect((w.get('[data-testid="doc-b"]').element as HTMLSelectElement).value).toBe('pending')
    expect((w.get('[data-testid="doc-c"]').element as HTMLSelectElement).value).toBe('not_needed')
  })

  it("holat o'zgarsa 'set' hodisasi chiqadi", async () => {
    const w = mountCard()
    await w.get('[data-testid="doc-b"]').setValue('received')
    expect(w.emitted('set')![0]).toEqual(['b', 'received'])
  })

  it("ruxsat yo'q (leads.manage): menyu o'chiq", () => {
    const w = mountCard(false)
    expect(w.get('[data-testid="doc-a"]').attributes('disabled')).toBeDefined()
  })
})
