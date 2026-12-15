import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import type { BoardCard } from '@/api/leads.api'
import LeadCard from './LeadCard.vue'

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const card = (over: Partial<BoardCard> = {}) =>
  ({
    id: 'l1',
    childFullName: 'Tozalangan lid',
    targetGrade: null,
    phone: '',
    direction: null,
    source: 'call',
    stage: 'lost',
    nextActionAt: null,
    nextActionNote: '',
    owner: null,
    waitlisted: false,
    piiPurgedAt: null,
    tasks: { open: 0, total: 0 },
    documents: { received: 0, total: 0 },
    ...over,
  }) as BoardCard
const mountCard = (c: BoardCard) =>
  mount(LeadCard, {
    props: { card: c, canManage: true, canConvert: true, now: new Date('2026-12-15T10:00:00Z') },
    global: { plugins: [i18n] },
  })

describe('LeadCard: tozalangan lid', () => {
  it("belgi bor, sudralmaydi (data-locked) va amallar menyusi yo'q", () => {
    const w = mountCard(card({ piiPurgedAt: '2026-12-01T00:00:00Z' }))
    expect(w.find('[data-testid="card-purged"]').exists()).toBe(true)
    expect(w.get('[data-testid="lead-card"]').attributes('data-locked')).toBe('true')
    expect(w.find('[data-testid="card-menu"]').exists()).toBe(false)
  })

  it('oddiy rad etilgan lidda belgi yo`q', () => {
    const w = mountCard(card())
    expect(w.find('[data-testid="card-purged"]').exists()).toBe(false)
  })
})
