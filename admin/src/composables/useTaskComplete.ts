import { reactive, ref } from 'vue'
import { leadsApi } from '@/api/leads.api'
import type { LeadCallOutcome, LeadTask, LeadTaskType } from '@/api/leads.api'
import { isApiError } from '@/api/errors'
import { localAt, localToIso } from '@/utils/leads'

export interface TaskCompleteForm {
  result: string
  outcome: LeadCallOutcome | ''
  /** Keyingi vazifa qo'yiladimi (standart: ha - lid vazifasiz qolmasin) */
  nextEnabled: boolean
  nextType: LeadTaskType
  nextDueAt: string
  nextNote: string
}

export type CompleteResult =
  | { status: 'done'; next: LeadTask | null }
  | { status: 'invalid' }
  | { status: 'already' }
  | { status: 'error'; error: unknown }

/**
 * "Vazifa bajarildi" oqimi (docs/LIDLAR_REJA.md §12.1): natija majburiy, qo'ng'iroqda natija tugmasi,
 * keyingi vazifa darhol taklif qilinadi.
 */
export function useTaskComplete(now: () => Date = () => new Date()) {
  const task = ref<Pick<LeadTask, 'id' | 'type'> | null>(null)
  const submitting = ref(false)
  const errors = ref<Record<string, string>>({})
  const form = reactive<TaskCompleteForm>({
    result: '',
    outcome: '',
    nextEnabled: true,
    nextType: 'call',
    nextDueAt: '',
    nextNote: '',
  })

  function begin(t: Pick<LeadTask, 'id' | 'type'>) {
    task.value = t
    errors.value = {}
    form.result = ''
    form.outcome = ''
    form.nextEnabled = true
    form.nextType = 'call'
    form.nextDueAt = localAt(now(), 1, 10)
    form.nextNote = ''
  }

  function cancel() {
    task.value = null
  }

  function validate(): boolean {
    const e: Record<string, string> = {}
    if (!form.result.trim()) e.result = 'required'
    if (task.value?.type === 'call' && !form.outcome) e.outcome = 'required'
    if (form.nextEnabled && !form.nextDueAt) e.nextDueAt = 'required'
    errors.value = e
    return Object.keys(e).length === 0
  }

  async function submit(): Promise<CompleteResult> {
    const t = task.value
    if (!t) return { status: 'invalid' }
    if (!validate()) return { status: 'invalid' }
    submitting.value = true
    try {
      const r = await leadsApi.completeTask(t.id, {
        result: form.result.trim(),
        outcome: t.type === 'call' && form.outcome ? form.outcome : undefined,
        next: form.nextEnabled
          ? {
              type: form.nextType,
              dueAt: localToIso(form.nextDueAt),
              note: form.nextNote.trim() || undefined,
            }
          : undefined,
      })
      task.value = null
      return { status: 'done', next: r.next }
    } catch (e) {
      // 409: vazifa allaqachon bajarilgan yoki bekor qilingan (boshqa xodim)
      if (isApiError(e) && e.status === 409) {
        task.value = null
        return { status: 'already' }
      }
      return { status: 'error', error: e }
    } finally {
      submitting.value = false
    }
  }

  return { task, form, errors, submitting, begin, cancel, submit }
}
