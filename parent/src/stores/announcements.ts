import { reactive } from 'vue'
import { api } from '@/lib/http'

/** O'qilmagan e'lonlar soni (qo'ng'iroqcha nishoni). Polling yo'q: ilova ochilganda, sahifa almashganda, oyna fokusida */
export const ann = reactive({ unread: 0 })

let inflight: Promise<void> | null = null

/** Bir vaqtdagi chaqiruvlar bitta so'rovga birlashadi; xatoda eski son qoladi */
export function refreshUnread(): Promise<void> {
  if (!inflight) {
    inflight = (async () => {
      try {
        const r = await api<{ count: number }>('/parent/announcements/unread-count')
        ann.unread = Number.isFinite(r.count) ? r.count : 0
      } catch {
        /* nishon yangilanmaydi: jim */
      } finally {
        inflight = null
      }
    })()
  }
  return inflight
}

export const setUnread = (n: number) => {
  ann.unread = Math.max(0, n)
}
export function resetAnnouncements() {
  ann.unread = 0
}
