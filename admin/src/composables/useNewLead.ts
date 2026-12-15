import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { leadsApi } from '@/api/leads.api'
import type {
  DuplicatesResult,
  LeadCreatePayload,
  LeadDuplicate,
  LeadRelation,
  LeadSource,
  LeadTaskType,
} from '@/api/leads.api'
import { isApiError } from '@/api/errors'
import { applyServerErrors } from '@/utils/errors'
import { localToIso } from '@/utils/leads'

export interface NewLeadForm {
  contactName: string
  relation: LeadRelation
  phone: string
  childFullName: string
  birthDate: string
  targetGrade: string
  targetAcademicYearId: string
  source: LeadSource
  /** '' = mas'ulsiz; aks holda xodim id si */
  ownerId: string
  sourceDetail: string
  currentSchool: string
  direction: string
  /** Birinchi vazifa */
  taskEnabled: boolean
  taskType: LeadTaskType
  taskDueAt: string
}

export type NewLeadResult =
  | { status: 'created'; id: string; taskFailed: boolean }
  | { status: 'duplicate' }
  | { status: 'invalid' }
  | { status: 'error'; error: unknown }

export const FORM_FIELDS = [
  'childFullName',
  'contactName',
  'phone',
  'birthDate',
  'targetGrade',
  'source',
] as const

const DEBOUNCE_MS = 450

/** Telefonda kamida 9 raqam bo'lsa takror tekshiruvi so'raladi (backend o'zi normallashtiradi) */
export const phoneReady = (p: string) => p.replace(/\D/g, '').length >= 9

/**
 * "Yangi lid" paneli mantiqi: telefon kiritilganda takror tekshiruvi (debounce), 409 da takrorlar
 * ro'yxati, "Boshqa bola - davom etish" (force) va birinchi vazifa (docs/LIDLAR_MAKET.html, 6-ekran).
 */
export interface NewLeadOptions {
  /** Yaratish usuli (standart: leadsApi.create); tadbirdagi "Kelib qoldi" formasi o'zini beradi */
  create?: (payload: LeadCreatePayload) => Promise<{ id: string }>
}

export function useNewLead(defaults: Partial<NewLeadForm> = {}, opts: NewLeadOptions = {}) {
  const initial = (): NewLeadForm => ({
    contactName: '',
    relation: 'mother',
    phone: '',
    childFullName: '',
    birthDate: '',
    targetGrade: '',
    targetAcademicYearId: '',
    source: 'call',
    ownerId: '',
    sourceDetail: '',
    currentSchool: '',
    direction: '',
    taskEnabled: false,
    taskType: 'call',
    taskDueAt: '',
    ...defaults,
  })
  const form = reactive<NewLeadForm>(initial())
  const errors = ref<Record<string, string>>({})
  const submitting = ref(false)
  const checking = ref(false)
  const dup = ref<DuplicatesResult | null>(null)
  /** Foydalanuvchi "Boshqa bola - davom etish" ni bosdi: saqlashda force yuboriladi */
  const acknowledged = ref(false)
  const formError = ref('')
  let timer: ReturnType<typeof setTimeout> | null = null
  let seq = 0

  async function runCheck() {
    const my = ++seq
    if (!phoneReady(form.phone)) {
      dup.value = null
      checking.value = false
      return
    }
    checking.value = true
    try {
      const r = await leadsApi.duplicates(form.phone, form.childFullName.trim() || undefined)
      if (my === seq) dup.value = r
    } catch {
      // Tekshiruv xatosi saqlashga to'sqinlik qilmaydi (server o'zi 409 beradi)
      if (my === seq) dup.value = null
    } finally {
      if (my === seq) checking.value = false
    }
  }

  watch(
    () => [form.phone, form.childFullName] as const,
    () => {
      acknowledged.value = false
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => void runCheck(), DEBOUNCE_MS)
    },
  )
  onBeforeUnmount(() => {
    if (timer) clearTimeout(timer)
  })

  const duplicates = computed<LeadDuplicate[]>(() => dup.value?.items ?? [])
  /** O'xshash ismli ochiq lid bor va hali tasdiqlanmagan: ogohlantirish (sariq) */
  const similar = computed(() => duplicates.value.filter((d) => d.similarName))
  const showDuplicateWarning = computed(() => similar.value.length > 0 && !acknowledged.value)
  /** Telefon bor, ism boshqa: oddiy eslatma (aka-uka bo'lishi mumkin) */
  const showSiblingNote = computed(
    () => duplicates.value.length > 0 && similar.value.length === 0 && !acknowledged.value,
  )
  const existingFamily = computed(() => dup.value?.existingFamily === true)

  function validate(): boolean {
    const e: Record<string, string> = {}
    if (form.childFullName.trim().length < 2) e.childFullName = 'required'
    if (!phoneReady(form.phone)) e.phone = 'required'
    if (form.taskEnabled && !form.taskDueAt) e.taskDueAt = 'required'
    errors.value = e
    return Object.keys(e).length === 0
  }

  function payload(force: boolean): LeadCreatePayload {
    const p: LeadCreatePayload = {
      childFullName: form.childFullName.trim(),
      contactName: form.contactName.trim(),
      relation: form.relation,
      phone: form.phone.trim(),
      source: form.source,
      force,
    }
    if (form.birthDate) p.birthDate = form.birthDate
    if (form.targetGrade !== '') p.targetGrade = Number(form.targetGrade)
    if (form.targetAcademicYearId) p.targetAcademicYearId = form.targetAcademicYearId
    if (form.ownerId) p.ownerId = form.ownerId
    if (form.sourceDetail.trim()) p.sourceDetail = form.sourceDetail.trim()
    if (form.currentSchool.trim()) p.currentSchool = form.currentSchool.trim()
    if (form.direction.trim()) p.direction = form.direction.trim()
    return p
  }

  async function submit(): Promise<NewLeadResult> {
    formError.value = ''
    if (!validate()) return { status: 'invalid' }
    submitting.value = true
    try {
      const body = payload(acknowledged.value)
      const lead = opts.create ? await opts.create(body) : await leadsApi.create(body)
      let taskFailed = false
      if (form.taskEnabled && form.taskDueAt) {
        try {
          await leadsApi.addTask(lead.id, {
            type: form.taskType,
            dueAt: localToIso(form.taskDueAt),
            assigneeId: form.ownerId || undefined,
          })
        } catch {
          taskFailed = true
        }
      }
      return { status: 'created', id: lead.id, taskFailed }
    } catch (e) {
      if (isApiError(e) && e.status === 409) {
        const data = e.data as { duplicates?: LeadDuplicate[] } | undefined
        if (data?.duplicates) {
          dup.value = {
            items: data.duplicates,
            existingFamily: dup.value?.existingFamily ?? false,
            existingFamilyStudents: dup.value?.existingFamilyStudents ?? 0,
          }
          acknowledged.value = false
          return { status: 'duplicate' }
        }
      }
      if (applyServerErrors(e, (m) => (errors.value = m), FORM_FIELDS)) return { status: 'invalid' }
      return { status: 'error', error: e }
    } finally {
      submitting.value = false
    }
  }

  /** "Boshqa bola - davom etish": ogohlantirish yopiladi, saqlashda force yuboriladi */
  function continueAnyway() {
    acknowledged.value = true
  }

  function reset() {
    Object.assign(form, initial())
    errors.value = {}
    dup.value = null
    acknowledged.value = false
    formError.value = ''
  }

  return {
    form,
    errors,
    submitting,
    checking,
    duplicates,
    showDuplicateWarning,
    showSiblingNote,
    existingFamily,
    acknowledged,
    formError,
    submit,
    continueAnyway,
    runCheck,
    reset,
  }
}
