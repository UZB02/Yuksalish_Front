import { computed, ref, type Ref } from 'vue'
import { isApiError } from '@/api/errors'
import { leadsApi } from '@/api/leads.api'
import type {
  ConvertContractPayload,
  ConvertParentPayload,
  ConvertPreview,
  ConvertResult,
  ConvertState,
} from '@/api/leads.api'

export type ConvertStep = 'student' | 'parent' | 'contract' | 'finish' | 'done'

/** Qadam natijasi: ko'rinish qatlami shunga qarab xabar chiqaradi */
export type ConvertOutcome =
  | { ok: true; result: ConvertResult }
  | { ok: false; kind: 'invalid' | 'classFull' | 'busy' | 'error'; error?: unknown }

export interface StudentForm {
  classId: string
  fullName: string
  birthDate: string | null
}

/** Sinf to'lganda server bergan ma'lumot (`error.data.code === 'classFull'`) */
export interface ClassFullInfo {
  capacity: number
  count: number
}

function classFullOf(e: unknown): ClassFullInfo | null {
  if (!isApiError(e) || e.status !== 409) return null
  const d = e.data as { code?: string; capacity?: number; count?: number } | undefined
  if (d?.code !== 'classFull') return null
  return { capacity: Number(d.capacity ?? 0), count: Number(d.count ?? 0) }
}

/**
 * "Qabul qilish" ustasi holati (docs/LIDLAR_L2_REJA.md §2-3, maket 5): oldindan ko'rish, qadamlar
 * (o'quvchi -> ota-ona -> shartnoma -> yakun). Har qadam serverda darhol saqlanadi, shu sababli
 * oyna qayta ochilganda `state` bo'yicha bajarilgan qadamlar o'tkazib yuboriladi.
 */
export function useLeadConvert(leadId: Ref<string | null>, canFinance: () => boolean) {
  const preview = ref<ConvertPreview | null>(null)
  const state = ref<ConvertState | null>(null)
  const loading = ref(false)
  const loadError = ref(false)
  const busy = ref(false)
  /** Sinf to'lganda (server 409): "Baribir qo'shish" ko'rsatiladi */
  const classFull = ref<ClassFullInfo | null>(null)
  let requestId = 0

  /** Shartnoma qadami faqat `finance.manage` bo'lsa va moliya yoqilgan bo'lsa ko'rinadi */
  const showContract = computed(() => canFinance() && !!preview.value?.financeEnabled)

  const step = computed<ConvertStep>(() => {
    const s = state.value
    if (!s) return 'student'
    if (s.finished) return 'done'
    if (!s.student) return 'student'
    if (!s.parent) return 'parent'
    if (showContract.value && !s.contract) return 'contract'
    return 'finish'
  })

  async function load() {
    const id = leadId.value
    if (!id) return
    const current = ++requestId
    loading.value = true
    loadError.value = false
    classFull.value = null
    try {
      const p = await leadsApi.convertPreview(id)
      if (current !== requestId) return
      preview.value = p
      state.value = p.state
    } catch {
      if (current === requestId) loadError.value = true
    } finally {
      if (current === requestId) loading.value = false
    }
  }

  function reset() {
    requestId++
    preview.value = null
    state.value = null
    loading.value = false
    loadError.value = false
    classFull.value = null
  }

  async function run(
    call: () => Promise<ConvertResult>,
    onError?: (e: unknown) => ConvertOutcome | null,
  ): Promise<ConvertOutcome> {
    if (busy.value) return { ok: false, kind: 'busy' }
    busy.value = true
    try {
      const result = await call()
      state.value = result.state
      return { ok: true, result }
    } catch (e) {
      const custom = onError?.(e)
      if (custom) return custom
      if (isApiError(e) && e.status === 409) {
        // Boshqa xodim band qilgan yoki shu lid allaqachon o'zgargan: holatni yangilaymiz
        await load()
        return { ok: false, kind: 'busy', error: e }
      }
      return { ok: false, kind: 'error', error: e }
    } finally {
      busy.value = false
    }
  }

  /** 1-qadam: yangi o'quvchi. `classFull` bo'lsa xodim tasdiqlagach `allowOverCapacity` bilan qayta chaqiriladi */
  async function createStudent(form: StudentForm, allowOverCapacity = false) {
    const id = leadId.value
    if (!id || !form.classId || form.fullName.trim().length < 2) {
      return { ok: false, kind: 'invalid' } as ConvertOutcome
    }
    return run(
      () =>
        leadsApi.convertStudent(id, {
          classId: form.classId,
          fullName: form.fullName.trim(),
          birthDate: form.birthDate || null,
          gender: preview.value?.lead.gender ?? null,
          allowOverCapacity,
        }),
      (e) => {
        const full = classFullOf(e)
        if (!full) return null
        classFull.value = full
        return { ok: false, kind: 'classFull', error: e }
      },
    )
  }

  /** 1-qadam (muqobil): takror topilgan mavjud o'quvchiga bog'lash */
  async function linkStudent(studentId: string) {
    const id = leadId.value
    if (!id) return { ok: false, kind: 'invalid' } as ConvertOutcome
    return run(() => leadsApi.convertStudent(id, { linkExistingStudentId: studentId }))
  }

  /** 2-qadam: ota-ona */
  async function saveParent(payload: ConvertParentPayload) {
    const id = leadId.value
    if (!id) return { ok: false, kind: 'invalid' } as ConvertOutcome
    return run(() => leadsApi.convertParent(id, payload))
  }

  /** 3-qadam (ixtiyoriy): shartnoma qoralamasi; to'lovchi havolasi ota-ona qadamidan olinadi */
  async function saveContract(payload: Omit<ConvertContractPayload, 'payerLinkId'>) {
    const id = leadId.value
    if (!id) return { ok: false, kind: 'invalid' } as ConvertOutcome
    const payerLinkId = state.value?.parent?.linkId ?? null
    return run(() => leadsApi.convertContract(id, { ...payload, payerLinkId }))
  }

  /** Yakun: lid "Qabul qilindi" ga o'tadi */
  async function finish() {
    const id = leadId.value
    if (!id) return { ok: false, kind: 'invalid' } as ConvertOutcome
    return run(() => leadsApi.convertFinish(id))
  }

  return {
    preview,
    state,
    loading,
    loadError,
    busy,
    classFull,
    showContract,
    step,
    load,
    reset,
    createStudent,
    linkStudent,
    saveParent,
    saveContract,
    finish,
  }
}
