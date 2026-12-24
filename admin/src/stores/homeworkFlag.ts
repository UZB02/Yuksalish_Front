import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { settingsApi } from '@/api/settings.api'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'

/**
 * Uy vazifasi bo'limi maktabda yoqilganmi: `settings/parents` -> effective.enabled && effective.homework.
 * Joriy maktab (superadmin: tanlangan maktab) uchun bir marta olinadi, maktab almashsa qayta yuklanadi.
 */
export const useHomeworkFlagStore = defineStore('homeworkFlag', () => {
  const auth = useAuthStore()
  const schoolCtx = useSchoolContextStore()

  /** null = hali noma'lum (yuklanmoqda yoki xato): kirish nuqtalari yashirin, ogohlantirish chiqmaydi */
  const value = ref<boolean | null>(null)
  const enabled = computed(() => value.value === true)
  const disabled = computed(() => value.value === false)

  const contextKey = computed(() => {
    const u = auth.user
    if (!u) return null
    if (u.role === 'superadmin') return schoolCtx.schoolId ? `s:${schoolCtx.schoolId}` : null
    return u.schoolId ? `u:${u.id}:${u.schoolId}` : null
  })

  let seq = 0
  async function load(): Promise<void> {
    const mine = ++seq
    if (!contextKey.value) return
    try {
      const schoolId = auth.user?.role === 'superadmin' ? schoolCtx.schoolId : null
      const res = await settingsApi.get('parents', schoolId ?? undefined)
      if (mine === seq) {
        value.value = res.effective.enabled === true && res.effective.homework === true
      }
    } catch {
      if (mine === seq) value.value = null
    }
  }

  watch(
    contextKey,
    () => {
      value.value = null
      void load()
    },
    { immediate: true },
  )

  return { enabled, disabled, refresh: load }
})
