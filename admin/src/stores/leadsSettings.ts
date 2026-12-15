import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { settingsApi } from '@/api/settings.api'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'

/**
 * Joriy maktabning lidlar sozlamasi (`leads.enabled`, rad etish sabablari). Maktab xodimi uchun
 * o'zining, superadmin uchun tanlangan maktab. `leads.*` ruxsati yo'q foydalanuvchi uchun so'rov
 * yuborilmaydi. Xato bo'lsa modul o'chiq hisoblanadi (menyu yashiriladi).
 */
export interface LeadDocumentDef {
  key: string
  title: string
  required: boolean
}
export interface LeadCriterionDef {
  key: string
  title: string
}

export interface LeadMessageTemplateDef {
  key: string
  title: string
  text: string
}

export const useLeadsSettingsStore = defineStore('leadsSettings', () => {
  const auth = useAuthStore()
  const schoolCtx = useSchoolContextStore()

  const enabled = ref(false)
  const lostReasons = ref<string[]>([])
  const documents = ref<LeadDocumentDef[]>([])
  const interviewCriteria = ref<LeadCriterionDef[]>([])
  const messageTemplates = ref<LeadMessageTemplateDef[]>([])
  const loadedKey = ref<string | null>(null)
  let pending: Promise<void> | null = null
  let pendingKey: string | null = null

  const loaded = computed(() => loadedKey.value !== null)

  const hasLeadsAccess = computed(() => {
    const u = auth.user
    if (!u) return false
    if (u.role === 'superadmin') return true
    return u.permissions.some((p) => p.startsWith('leads.'))
  })

  const contextKey = computed(() => {
    const u = auth.user
    if (!u || !hasLeadsAccess.value) return null
    if (u.role === 'superadmin') return schoolCtx.schoolId ? `s:${schoolCtx.schoolId}` : null
    return u.schoolId ? `u:${u.id}:${u.schoolId}` : null
  })

  function clear() {
    enabled.value = false
    lostReasons.value = []
    documents.value = []
    interviewCriteria.value = []
    messageTemplates.value = []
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
        const res = await settingsApi.get('leads', schoolId ?? undefined)
        if (contextKey.value !== key) return // maktab almashgan: eskirgan javob
        enabled.value = res.effective.enabled === true
        lostReasons.value = Array.isArray(res.effective.lostReasons)
          ? [...res.effective.lostReasons]
          : []
        documents.value = Array.isArray(res.effective.documents)
          ? (res.effective.documents as LeadDocumentDef[]).map((d) => ({ ...d }))
          : []
        interviewCriteria.value = Array.isArray(res.effective.interviewCriteria)
          ? (res.effective.interviewCriteria as LeadCriterionDef[]).map((d) => ({ ...d }))
          : []
        messageTemplates.value = Array.isArray(res.effective.messageTemplates)
          ? (res.effective.messageTemplates as LeadMessageTemplateDef[]).map((d) => ({ ...d }))
          : []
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
    lostReasons,
    documents,
    interviewCriteria,
    messageTemplates,
    loaded,
    load,
    refresh,
    clear,
  }
})
