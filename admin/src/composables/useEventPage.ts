import { computed, ref, type Ref } from 'vue'
import { admissionEventsApi } from '@/api/admissionEvents.api'
import type {
  AdmissionEvent,
  EventRegistration,
  PushToExamResult,
  RegStatus,
} from '@/api/admissionEvents.api'
import { isApiError } from '@/api/errors'

/** Tadbir sahifasi holati: tadbir, ishtirokchilar, holat o'zgartirish, bekor/yakun, imtihonga qo'shish */
export function useEventPage(id: Ref<string>) {
  const event = ref<AdmissionEvent | null>(null)
  const regs = ref<EventRegistration[]>([])
  const loading = ref(false)
  const error = ref<'notFound' | 'failed' | null>(null)
  const busyReg = ref<string | null>(null)

  async function loadRegs() {
    regs.value = (await admissionEventsApi.registrations(id.value)).items
  }

  async function load() {
    loading.value = true
    error.value = null
    try {
      const [e] = await Promise.all([admissionEventsApi.get(id.value), loadRegs()])
      event.value = e
    } catch (e) {
      event.value = null
      error.value = isApiError(e) && e.status === 404 ? 'notFound' : 'failed'
    } finally {
      loading.value = false
    }
  }

  /** Jim yangilash (spinnersiz): sanoqlar va ro'yxat */
  async function refresh() {
    try {
      const [e] = await Promise.all([admissionEventsApi.get(id.value), loadRegs()])
      event.value = e
    } catch {
      // eski ma'lumot qoladi
    }
  }

  const activeRegs = computed(() => regs.value.filter((r) => r.status !== 'cancelled'))
  const attendedCount = computed(() => regs.value.filter((r) => r.status === 'attended').length)
  /** "Imtihonga qo'shish (N)": bekor qilinmaganlar, yoki faqat kelganlar */
  const pushCount = (attendedOnly: boolean) =>
    attendedOnly ? attendedCount.value : activeRegs.value.length
  /** Lid ro'yxatdan allaqachon yozilganmi (bekor qilinmagan) */
  const registeredLeadIds = computed(() => new Set(activeRegs.value.map((r) => r.leadId)))

  /** Keldi / kelmadi / bekor. Xato bo'lsa chaqiruvchiga tashlanadi */
  async function setStatus(r: EventRegistration, status: Exclude<RegStatus, 'registered'>) {
    busyReg.value = r.id
    try {
      await admissionEventsApi.setStatus(id.value, r.id, status)
      await refresh()
    } finally {
      busyReg.value = null
    }
  }

  async function moveSlot(r: EventRegistration, slotAt: string) {
    busyReg.value = r.id
    try {
      await admissionEventsApi.moveSlot(id.value, r.id, slotAt)
      await refresh()
    } finally {
      busyReg.value = null
    }
  }

  async function cancelEvent() {
    const r = await admissionEventsApi.cancel(id.value)
    event.value = r.event
    await loadRegs().catch(() => undefined)
    return r.cancelledRegistrations
  }

  async function finishEvent() {
    const r = await admissionEventsApi.done(id.value)
    event.value = r.event
    await loadRegs().catch(() => undefined)
    return r.noShowMarked
  }

  async function setExamSession(sessionId: string | null) {
    event.value = await admissionEventsApi.setExamSession(id.value, sessionId)
  }

  async function pushToExam(attendedOnly: boolean): Promise<PushToExamResult> {
    const r = await admissionEventsApi.pushToExam(id.value, attendedOnly)
    await refresh()
    return r
  }

  return {
    event,
    regs,
    loading,
    error,
    busyReg,
    activeRegs,
    attendedCount,
    registeredLeadIds,
    pushCount,
    load,
    refresh,
    setStatus,
    moveSlot,
    cancelEvent,
    finishEvent,
    setExamSession,
    pushToExam,
  }
}
