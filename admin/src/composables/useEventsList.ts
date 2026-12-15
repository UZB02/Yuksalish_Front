import { computed, ref } from 'vue'
import { admissionEventsApi } from '@/api/admissionEvents.api'
import type { AdmissionEvent } from '@/api/admissionEvents.api'

export type EventsTab = 'upcoming' | 'past'

/**
 * Tadbirlar ro'yxati (maket 8): "Kelgusi" = rejalashtirilgan (vaqti o'tib, hali yakunlanmaganlar ham:
 * ularni yakunlash kerak), "O'tgan" = yakunlangan va bekor qilingan (yangisi birinchi).
 */
export function useEventsList() {
  const items = ref<AdmissionEvent[]>([])
  const loading = ref(false)
  const error = ref(false)
  const tab = ref<EventsTab>('upcoming')

  async function load() {
    loading.value = true
    error.value = false
    try {
      items.value = (await admissionEventsApi.list()).items
    } catch {
      items.value = []
      error.value = true
    } finally {
      loading.value = false
    }
  }

  const upcoming = computed(() =>
    items.value
      .filter((e) => e.status === 'planned')
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
  )
  const past = computed(() =>
    items.value
      .filter((e) => e.status !== 'planned')
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
  )
  const shown = computed(() => (tab.value === 'upcoming' ? upcoming.value : past.value))

  return { items, loading, error, tab, upcoming, past, shown, load }
}
