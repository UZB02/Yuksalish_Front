import { computed, ref } from 'vue'
import { leadsApi } from '@/api/leads.api'
import type { BoardCard, LeadFilters, LeadStage, StagePayload } from '@/api/leads.api'
import { LEAD_BOARD_STAGES } from '@/api/leads.api'
import { isApiError } from '@/api/errors'

export type BoardColumns = Record<
  LeadStage,
  { count: number; hasMore: boolean; cards: BoardCard[] }
>

/** `drop()` natijasi: ko'rinish qatlami shunga qarab xabar chiqaradi */
export type DropResult =
  | 'noop'
  | 'saved'
  | 'won-blocked'
  | 'locked'
  | 'lost-modal'
  /** "Qabul qilindi" ustuniga tashlandi: qabul qilish ustasi ochiladi (karta ko'chirilmaydi) */
  | 'convert'
  | 'conflict'
  | 'error'

const emptyColumns = (): BoardColumns => ({
  new: { count: 0, hasMore: false, cards: [] },
  contacted: { count: 0, hasMore: false, cards: [] },
  visit: { count: 0, hasMore: false, cards: [] },
  assessment: { count: 0, hasMore: false, cards: [] },
  offer: { count: 0, hasMore: false, cards: [] },
  won: { count: 0, hasMore: false, cards: [] },
  lost: { count: 0, hasMore: false, cards: [] },
})

/** Tartib: keyingi harakat vaqti bo'yicha (muddati o'tganlar tepada), vaqtsizlar oxirida */
function byNextAction(a: BoardCard, b: BoardCard): number {
  if (a.nextActionAt && b.nextActionAt) return a.nextActionAt.localeCompare(b.nextActionAt)
  if (a.nextActionAt) return -1
  if (b.nextActionAt) return 1
  return 0
}

/**
 * Kanban holati va sudrash mantiqi (docs/LIDLAR_REJA.md §3): kartani avval ekranda ko'chiramiz, server
 * rad etsa joyiga qaytaramiz. "Rad etildi" - sabab oynasi orqali; "Qabul qilindi" - qabul qilish ustasi (L2).
 */
export function useLeadsBoard() {
  const columns = ref<BoardColumns>(emptyColumns())
  const lostReasons = ref<{ reason: string; count: number }[]>([])
  const total = ref(0)
  const loading = ref(false)
  const loadError = ref(false)
  const filters = ref<LeadFilters>({})
  const overdueOnly = ref(false)
  /** "Rad etildi" oynasini kutayotgan ko'chirish */
  const pendingLost = ref<{ id: string; from: LeadStage } | null>(null)
  let requestId = 0

  async function load(silent = false) {
    const current = ++requestId
    if (!silent) loading.value = true
    loadError.value = false
    try {
      const b = await leadsApi.board(filters.value)
      if (current !== requestId) return
      const cols = emptyColumns()
      for (const s of b.stages) {
        cols[s.stage] = { count: s.count, hasMore: s.hasMore, cards: s.cards }
      }
      columns.value = cols
      lostReasons.value = b.lostReasons
      total.value = b.total
    } catch {
      if (current === requestId) loadError.value = true
    } finally {
      if (current === requestId) loading.value = false
    }
  }

  /** Ko'rinadigan kartalar ("Faqat muddati o'tgan" filtri mijozda) */
  function visibleCards(stage: LeadStage, now = new Date()): BoardCard[] {
    const list = columns.value[stage].cards
    if (!overdueOnly.value) return list
    return list.filter((c) => c.nextActionAt && new Date(c.nextActionAt) < now)
  }

  const openCount = computed(() =>
    (['new', 'contacted', 'visit', 'assessment', 'offer'] as const).reduce(
      (n, s) => n + columns.value[s].count,
      0,
    ),
  )

  const owners = computed(() => {
    const map = new Map<string, string>()
    for (const s of LEAD_BOARD_STAGES) {
      for (const c of columns.value[s].cards) {
        if (c.owner?.id) map.set(c.owner.id, c.owner.fullName ?? '')
      }
    }
    return map
  })

  /** Kartani ustundan ustunga ko'chirish (optimistik). Qaytaradigan: rollback uchun joy */
  function takeCard(id: string, from: LeadStage) {
    const col = columns.value[from]
    const index = col.cards.findIndex((c) => c.id === id)
    if (index === -1) return null
    const [card] = col.cards.splice(index, 1)
    col.count = Math.max(0, col.count - 1)
    return { card: card!, index }
  }

  function putCard(card: BoardCard, to: LeadStage, index?: number) {
    const col = columns.value[to]
    const moved: BoardCard = { ...card, stage: to }
    if (index === undefined) {
      col.cards.push(moved)
      col.cards.sort(byNextAction)
    } else {
      col.cards.splice(index, 0, card)
    }
    col.count += 1
  }

  async function commit(
    id: string,
    from: LeadStage,
    to: LeadStage,
    extra: Partial<StagePayload> = {},
  ): Promise<DropResult> {
    const taken = takeCard(id, from)
    if (!taken) return 'noop'
    putCard(taken.card, to)
    try {
      await leadsApi.changeStage(id, { stage: to, expectedStage: from, ...extra })
      return 'saved'
    } catch (e) {
      // Joyiga qaytaramiz: yangi joydan olib, eskisiga qo'yamiz
      takeCard(id, to)
      putCard(taken.card, from, taken.index)
      if (isApiError(e) && e.status === 409) {
        // Boshqa xodim o'zgartirgan: doskani serverdan yangilaymiz
        await load(true)
        return 'conflict'
      }
      return 'error'
    }
  }

  /** Sudrash tugadi yoki "⋯" menyusidan tanlandi */
  async function drop(
    id: string,
    from: LeadStage,
    to: LeadStage,
    opts: { canConvert?: boolean } = {},
  ): Promise<DropResult> {
    if (from === to) return 'noop'
    if (from === 'won' || from === 'lost') return 'locked'
    if (to === 'won') return opts.canConvert ? 'convert' : 'won-blocked'
    if (to === 'lost') {
      pendingLost.value = { id, from }
      return 'lost-modal'
    }
    return commit(id, from, to)
  }

  /** "Rad etildi" oynasida tasdiqlandi */
  async function confirmLost(payload: {
    lostReason: string
    lostNote?: string
    remindAt?: string
  }): Promise<DropResult> {
    const p = pendingLost.value
    if (!p) return 'noop'
    const r = await commit(p.id, p.from, 'lost', payload)
    pendingLost.value = null
    if (r === 'saved') await load(true) // sabablar qatori yangilanadi
    return r
  }

  /** Oyna bekor qilindi: karta joyida qoladi (ko'chirilmagan) */
  function cancelLost() {
    pendingLost.value = null
  }

  /** Sudralayotgan karta ekranda joyiga qaytarilishi uchun ustun ro'yxatini yangilash */
  function pendingLostCard(): BoardCard | null {
    const p = pendingLost.value
    return p ? (columns.value[p.from].cards.find((c) => c.id === p.id) ?? null) : null
  }

  return {
    columns,
    lostReasons,
    total,
    loading,
    loadError,
    filters,
    overdueOnly,
    pendingLost,
    openCount,
    owners,
    load,
    visibleCards,
    drop,
    confirmLost,
    cancelLost,
    pendingLostCard,
  }
}
