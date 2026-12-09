import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { settingsApi } from '@/api/settings.api'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'

const DEFAULT_THRESHOLD = 1_000_000

/**
 * Joriy maktabning moliya sozlamasi (`finance.enabled`, `twoPersonThreshold`).
 * Maktab xodimi uchun o'zining, superadmin uchun tanlangan maktab. Moliya ruxsati yo'q foydalanuvchi
 * uchun so'rov yuborilmaydi. Xato bo'lsa modul o'chiq hisoblanadi (menyu yashiriladi).
 */
export const useFinanceSettingsStore = defineStore('financeSettings', () => {
  const auth = useAuthStore()
  const schoolCtx = useSchoolContextStore()

  const enabled = ref(false)
  const twoPersonThreshold = ref(DEFAULT_THRESHOLD)
  const cashDayClosing = ref(true)
  const contractFields = ref({ pinfl: false, passport: false })
  const loadedKey = ref<string | null>(null)
  let pending: Promise<void> | null = null
  let pendingKey: string | null = null

  /** Sozlama yuklangan (xato yoki maktab tanlanmagan bo'lsa false) */
  const loaded = computed(() => loadedKey.value !== null)

  const hasFinanceAccess = computed(() => {
    const u = auth.user
    if (!u) return false
    if (u.role === 'superadmin') return true
    return u.permissions.some((p) => p.startsWith('finance.'))
  })

  const contextKey = computed(() => {
    const u = auth.user
    if (!u || !hasFinanceAccess.value) return null
    if (u.role === 'superadmin') return schoolCtx.schoolId ? `s:${schoolCtx.schoolId}` : null
    return u.schoolId ? `u:${u.id}:${u.schoolId}` : null
  })

  function clear() {
    enabled.value = false
    twoPersonThreshold.value = DEFAULT_THRESHOLD
    cashDayClosing.value = true
    contractFields.value = { pinfl: false, passport: false }
    loadedKey.value = null
  }

  async function load(): Promise<void> {
    const key = contextKey.value
    if (!key) {
      clear()
      return
    }
    if (loadedKey.value === key) return
    if (pending && pendingKey === key) return pending
    pendingKey = key
    const run = (async () => {
      try {
        const schoolId = auth.user?.role === 'superadmin' ? schoolCtx.schoolId : null
        const res = await settingsApi.get('finance', schoolId ?? undefined)
        if (contextKey.value !== key) return // maktab almashgan: eskirgan javob
        enabled.value = res.effective.enabled === true
        const th = res.effective.twoPersonThreshold
        twoPersonThreshold.value = Number.isFinite(th) && th > 0 ? th : DEFAULT_THRESHOLD
        cashDayClosing.value = res.effective.cashDayClosing !== false
        contractFields.value = {
          pinfl: res.effective.contractFields?.pinfl === true,
          passport: res.effective.contractFields?.passport === true,
        }
        loadedKey.value = key
      } catch {
        if (contextKey.value === key) clear()
      }
    })()
    pending = run
    try {
      await run
    } finally {
      if (pending === run) pending = null
    }
  }

  async function refresh(): Promise<void> {
    loadedKey.value = null
    await load()
  }

  // Foydalanuvchi yoki maktab almashsa: avval o'chiramiz (eski maktab menyusi qolmasin), keyin yuklaymiz
  watch(
    contextKey,
    (key) => {
      clear()
      if (key) void load()
    },
    { immediate: true },
  )

  return {
    enabled,
    loaded,
    twoPersonThreshold,
    cashDayClosing,
    contractFields,
    load,
    refresh,
    clear,
  }
})
