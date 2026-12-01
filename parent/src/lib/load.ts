import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { api, apiBlob, isNotFound } from './http'
import { kids, markSection } from '@/stores/children'
import type { Section } from './types'

export interface Loader<T> {
  data: Ref<T | null>
  loading: Ref<boolean>
  error: Ref<boolean>
  /** bo'lim sozlamada o'chiq (404) */
  hidden: Ref<boolean>
  reload: () => Promise<void>
}

/**
 * Tanlangan farzand uchun so'rov. Farzand yoki `deps` o'zgarsa qayta yuklaydi.
 * `section` berilsa va 404 kelsa — xato emas, bo'lim yashiriladi.
 */
export function useChildLoad<T>(
  path: (linkId: string) => string | null,
  opts: { section?: Section; deps?: () => unknown } = {},
): Loader<T> {
  const data = ref<T | null>(null) as Ref<T | null>
  const loading = ref(false)
  const error = ref(false)
  const hidden = ref(false)
  let seq = 0

  async function reload() {
    const id = kids.currentId
    const p = id ? path(id) : null
    if (!p) {
      data.value = null
      return
    }
    const mine = ++seq
    loading.value = true
    error.value = false
    hidden.value = false
    try {
      const r = await api<T>(p)
      if (mine === seq) data.value = r
      if (opts.section) markSection(opts.section, true)
    } catch (e) {
      if (mine !== seq) return
      data.value = null
      if (opts.section && isNotFound(e)) {
        markSection(opts.section, false)
        hidden.value = true
      } else error.value = true
    } finally {
      if (mine === seq) loading.value = false
    }
  }

  watch(() => [kids.currentId, opts.deps?.()], reload, { immediate: true })
  onBeforeUnmount(() => {
    seq++
  })
  return { data, loading, error, hidden, reload }
}

/** Rasm: Authorization bilan fetch -> blob URL (almashganda va chiqishda revoke) */
export function usePhoto(path: () => string | null) {
  const url = ref<string | null>(null)
  let current: string | null = null
  let seq = 0
  const clear = () => {
    if (current) URL.revokeObjectURL(current)
    current = null
    url.value = null
  }
  watch(
    path,
    async (p) => {
      const mine = ++seq
      clear()
      if (!p) return
      try {
        const blob = await apiBlob(p)
        if (mine !== seq) return
        current = URL.createObjectURL(blob)
        url.value = current
      } catch {
        /* rasm yo'q: bosh harflar ko'rsatiladi */
      }
    },
    { immediate: true },
  )
  onBeforeUnmount(() => {
    seq++
    clear()
  })
  return url
}
