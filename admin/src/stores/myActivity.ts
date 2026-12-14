import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { teacherActivityApi, type MyWarning } from '@/api/teacherActivity.api'

/**
 * O'qituvchining o'ziga yuborilgan ogohlantirishlari (faqat o'zi). Layout banneri va
 * "Mening faolligim" sahifasi umumiy foydalanadi; `seenAt` yo'qlari "yangi".
 */
export const useMyActivityStore = defineStore('my-activity', () => {
  const warnings = ref<MyWarning[]>([])
  const loaded = ref(false)

  const unseen = computed(() => warnings.value.filter((w) => !w.seenAt))

  async function load() {
    const res = await teacherActivityApi.myWarnings()
    warnings.value = res.warnings
    loaded.value = true
  }

  /** Banner uchun jim yuklash: xato (tarmoq, o'chiq modul) bannerni shunchaki ko'rsatmaydi */
  async function refreshQuiet() {
    try {
      await load()
    } catch {
      // ogohlantirish yo'q deb hisoblanadi
    }
  }

  async function markAllSeen() {
    const ids = unseen.value.map((w) => w.id)
    await Promise.all(
      ids.map(async (id) => {
        try {
          const r = await teacherActivityApi.markSeen(id)
          const w = warnings.value.find((x) => x.id === id)
          if (w) w.seenAt = r.seenAt
        } catch {
          // keyingi ochilishda qayta uriniladi
        }
      }),
    )
  }

  function reset() {
    warnings.value = []
    loaded.value = false
  }

  return { warnings, loaded, unseen, load, refreshQuiet, markAllSeen, reset }
})
