import { ref } from 'vue'
import { defineStore } from 'pinia'
import { leadsApi } from '@/api/leads.api'

/**
 * Mening muddati o'tgan lid vazifalarim soni: yon menyudagi "Mening vazifalarim" nishoni uchun.
 * Modul o'chiq (403) yoki xato bo'lsa jim: nishon ko'rinmaydi.
 */
export const useLeadTasksStore = defineStore('leadTasks', () => {
  const overdue = ref(0)
  const loaded = ref(false)

  async function refresh() {
    try {
      const r = await leadsApi.myTasks('overdue')
      overdue.value = r.counts.overdue
    } catch {
      overdue.value = 0
    } finally {
      loaded.value = true
    }
  }
  function set(n: number) {
    overdue.value = n
  }
  return { overdue, loaded, refresh, set }
})
