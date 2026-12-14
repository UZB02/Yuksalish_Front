import { ref } from 'vue'
import { settingsApi } from '@/api/settings.api'
import { DEFAULT_MIN_GRADED_PCT } from '@/utils/teacherActivity'

/**
 * Maktabning samarali `teacherActivity` sozlamasi (chegara chizig'i va "yoqilmagan" izohi uchun).
 * O'qib bo'lmasa (ruxsat/tarmoq) standart chegara qoladi va `enabled` noma'lum (null) bo'ladi.
 */
export function useActivitySettings() {
  const minGradedPct = ref(DEFAULT_MIN_GRADED_PCT)
  const enabled = ref<boolean | null>(null)
  async function load() {
    try {
      const res = await settingsApi.get('teacherActivity')
      minGradedPct.value = Number(res.effective.minGradedPct) || DEFAULT_MIN_GRADED_PCT
      enabled.value = !!res.effective.enabled
    } catch {
      enabled.value = null
    }
  }
  return { minGradedPct, enabled, load }
}
