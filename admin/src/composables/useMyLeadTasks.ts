import { ref } from 'vue'
import { leadsApi } from '@/api/leads.api'
import type { MyLeadTask, TaskBucket } from '@/api/leads.api'

export interface TaskGroups {
  overdue: MyLeadTask[]
  today: MyLeadTask[]
  tomorrow: MyLeadTask[]
  /** "Shu hafta": bugun va ertadan keyingi kunlar */
  week: MyLeadTask[]
}

/**
 * "Mening vazifalarim": to'rt guruh (muddati o'tgan, bugun, ertaga, shu hafta). Guruh chegaralari
 * backendda (Asia/Tashkent kunlari): har guruh o'z so'rovi bilan olinadi, "hafta" takrorlardan tozalanadi.
 */
export function useMyLeadTasks() {
  const groups = ref<TaskGroups>({ overdue: [], today: [], tomorrow: [], week: [] })
  const counts = ref<Record<TaskBucket, number>>({ overdue: 0, today: 0, tomorrow: 0, week: 0 })
  const loading = ref(false)
  const error = ref(false)

  async function load() {
    loading.value = true
    error.value = false
    try {
      const [overdue, today, tomorrow, week] = await Promise.all([
        leadsApi.myTasks('overdue'),
        leadsApi.myTasks('today'),
        leadsApi.myTasks('tomorrow'),
        leadsApi.myTasks('week'),
      ])
      const seen = new Set<string>()
      const take = (items: MyLeadTask[]) =>
        items.filter((x) => {
          if (seen.has(x.id)) return false
          seen.add(x.id)
          return true
        })
      groups.value = {
        overdue: take(overdue.items),
        today: take(today.items),
        tomorrow: take(tomorrow.items),
        week: take(week.items),
      }
      counts.value = overdue.counts
    } catch {
      error.value = true
    } finally {
      loading.value = false
    }
  }

  return { groups, counts, loading, error, load }
}
