import { ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { financeErrorMessage } from '@/utils/financeErrors'

/** Hisobot yuklovchi: eski javob yangisini bosib ketmaydi (seq), xato matni tayyor. */
export function useReportData<T>(fetcher: () => Promise<T>) {
  const { t } = useI18n()
  const data = shallowRef<T | null>(null)
  const loading = ref(false)
  const error = ref('')
  let seq = 0

  async function load() {
    const cur = ++seq
    loading.value = true
    error.value = ''
    try {
      const res = await fetcher()
      if (cur !== seq) return null
      data.value = res
      return res
    } catch (e) {
      if (cur !== seq) return null
      data.value = null
      error.value = financeErrorMessage(e, t)
      return null
    } finally {
      if (cur === seq) loading.value = false
    }
  }
  return { data, loading, error, load }
}
