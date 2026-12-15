import { ref, type Ref } from 'vue'
import { leadsApi } from '@/api/leads.api'
import type {
  ActivityPayload,
  InterviewPayload,
  LeadActivity,
  LeadDocStatus,
  LeadDetail,
  LeadStage,
  LeadTask,
  StagePayload,
} from '@/api/leads.api'
import { isApiError } from '@/api/errors'

export type StageResult = 'saved' | 'same' | 'won-blocked' | 'conflict' | 'error'

const ACTIVITY_LIMIT = 20

/** Lid profili holati: ma'lumot, vazifalar, faoliyat tarixi va bosqich o'zgartirish (docs/LIDLAR_MAKET.html, 4-ekran) */
export function useLeadProfile(id: Ref<string>) {
  const lead = ref<LeadDetail | null>(null)
  const tasks = ref<LeadTask[]>([])
  const activities = ref<LeadActivity[]>([])
  const activityTotal = ref(0)
  const loading = ref(false)
  /** 404 (boshqa maktab lidi ham) yoki boshqa xato */
  const error = ref<'notFound' | 'failed' | null>(null)
  let activityPage = 1

  async function loadTasks() {
    try {
      tasks.value = (await leadsApi.tasks(id.value)).items
    } catch {
      tasks.value = []
    }
  }

  async function loadActivities(reset = true) {
    if (reset) activityPage = 1
    const page = await leadsApi.activities(id.value, { page: activityPage, limit: ACTIVITY_LIMIT })
    activities.value = reset ? page.items : [...activities.value, ...page.items]
    activityTotal.value = page.meta.total
  }

  async function load() {
    loading.value = true
    error.value = null
    try {
      const [l] = await Promise.all([leadsApi.get(id.value), loadTasks(), loadActivities(true)])
      lead.value = l
    } catch (e) {
      lead.value = null
      error.value = isApiError(e) && e.status === 404 ? 'notFound' : 'failed'
    } finally {
      loading.value = false
    }
  }

  /** Lid va vazifa/faoliyatni jim yangilash (spinnersiz) */
  async function refresh() {
    try {
      const [l] = await Promise.all([leadsApi.get(id.value), loadTasks(), loadActivities(true)])
      lead.value = l
    } catch {
      // eski ma'lumot qoladi
    }
  }

  async function moreActivities() {
    activityPage += 1
    try {
      await loadActivities(false)
    } catch {
      activityPage -= 1
    }
  }

  /**
   * Bosqichni o'zgartirish (bosqichlar chizig'i, sabab oynasi). `won` ga bu yo'l bilan o'tilmaydi.
   * 409: boshqa xodim o'zgartirgan - lid yangilanadi.
   */
  async function setStage(
    to: LeadStage,
    extra: Pick<StagePayload, 'lostReason' | 'lostNote' | 'remindAt'> = {},
  ): Promise<StageResult> {
    const cur = lead.value
    if (!cur) return 'error'
    if (to === 'won') return 'won-blocked'
    if (cur.stage === to) return 'same'
    try {
      lead.value = await leadsApi.changeStage(cur.id, {
        stage: to,
        expectedStage: cur.stage,
        ...extra,
      })
      await loadActivities(true)
      return 'saved'
    } catch (e) {
      if (isApiError(e) && e.status === 409) {
        await refresh()
        return 'conflict'
      }
      return 'error'
    }
  }

  async function logActivity(p: ActivityPayload) {
    const a = await leadsApi.addActivity(id.value, p)
    activities.value = [a, ...activities.value]
    activityTotal.value += 1
    return a
  }

  async function cancelTask(taskId: string) {
    await leadsApi.cancelTask(id.value, taskId)
    await Promise.all([loadTasks(), refreshLeadOnly()])
  }

  async function refreshLeadOnly() {
    try {
      lead.value = await leadsApi.get(id.value)
    } catch {
      // eski ma'lumot qoladi
    }
  }

  async function assignTo(userId: string | null) {
    lead.value = await leadsApi.update(id.value, { ownerId: userId })
  }

  // ---------- L2: hujjatlar, imtihon, suhbat, kutish ro'yxati ----------
  /** Server yangilangan lidni qaytaradi: profilni almashtiramiz va faoliyat tarixini jim yangilaymiz */
  async function applyLead(next: LeadDetail) {
    lead.value = next
    try {
      await loadActivities(true)
    } catch {
      // tarix eski qoladi
    }
  }

  async function setDocument(key: string, status: LeadDocStatus) {
    await applyLead(await leadsApi.setDocument(id.value, key, status))
  }

  async function saveInterview(payload: InterviewPayload) {
    await applyLead(await leadsApi.setInterview(id.value, payload))
  }

  async function saveWaitlist(payload: { grade: number; academicYearId: string }) {
    await applyLead(await leadsApi.setWaitlist(id.value, payload))
  }

  async function removeWaitlist() {
    await applyLead(await leadsApi.clearWaitlist(id.value))
  }

  /** Nomzod yaratish (`candidateId` yo'q) yoki mavjudiga bog'lash */
  async function linkExam(candidateId?: string) {
    const r = await leadsApi.examCandidate(id.value, candidateId)
    await applyLead(r.lead)
    return r.created
  }

  return {
    applyLead,
    setDocument,
    saveInterview,
    saveWaitlist,
    removeWaitlist,
    linkExam,
    lead,
    tasks,
    activities,
    activityTotal,
    loading,
    error,
    load,
    refresh,
    loadTasks,
    moreActivities,
    setStage,
    logActivity,
    cancelTask,
    refreshLeadOnly,
    assignTo,
  }
}
