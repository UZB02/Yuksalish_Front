<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { academicYearsApi } from '@/api/academicYears.api'
import { leadsApi } from '@/api/leads.api'
import type { LeadDetail } from '@/api/leads.api'
import type { AcademicYear } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import type { SelectOption } from '@/components/ui/BaseSelect.vue'
import type { NewLeadForm } from '@/composables/useNewLead'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { applyServerErrors, detailedErrorMessage } from '@/utils/errors'
import { toDateInput } from '@/utils/format'
import LeadFormFields from './LeadFormFields.vue'

const props = defineProps<{ open: boolean; lead: LeadDetail }>()
const emit = defineEmits<{ close: []; saved: [lead: LeadDetail] }>()

const { t } = useI18n()
const toast = useToast()
const auth = useAuthStore()

const form = reactive<NewLeadForm>({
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
})
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const years = ref<AcademicYear[]>([])

onMounted(async () => {
  try {
    years.value = (await academicYearsApi.list()).items
  } catch {
    // ixtiyoriy
  }
})

watch(
  () => props.open,
  (o) => {
    if (!o) return
    const l = props.lead
    Object.assign(form, {
      contactName: l.contactName,
      relation: l.relation,
      phone: l.phone,
      childFullName: l.childFullName,
      birthDate: toDateInput(l.birthDate),
      targetGrade: l.targetGrade === null ? '' : String(l.targetGrade),
      targetAcademicYearId: l.targetAcademicYearId ?? '',
      source: l.source,
      ownerId: l.ownerId ?? '',
      sourceDetail: l.sourceDetail ?? '',
      currentSchool: l.currentSchool ?? '',
      direction: l.direction ?? '',
    })
    errors.value = {}
  },
  { immediate: true },
)

const ownerOptions = computed<SelectOption[]>(() => {
  const list: SelectOption[] = [{ value: '', label: t('leads.form.ownerNone') }]
  const me = auth.user?.id
  if (me) list.push({ value: me, label: t('leads.form.ownerMe') })
  if (props.lead.ownerId && props.lead.ownerId !== me) {
    list.push({
      value: props.lead.ownerId,
      label: props.lead.owner?.fullName ?? props.lead.ownerId,
    })
  }
  return list
})
const yearOptions = computed<SelectOption[]>(() =>
  years.value.map((y) => ({ value: y.id, label: y.name })),
)

async function save() {
  const e: Record<string, string> = {}
  if (form.childFullName.trim().length < 2) e.childFullName = 'required'
  if (form.phone.replace(/\D/g, '').length < 9) e.phone = 'required'
  errors.value = e
  if (Object.keys(e).length) return
  saving.value = true
  try {
    const updated = await leadsApi.update(props.lead.id, {
      childFullName: form.childFullName.trim(),
      contactName: form.contactName.trim(),
      relation: form.relation,
      phone: form.phone.trim(),
      birthDate: form.birthDate || null,
      targetGrade: form.targetGrade === '' ? null : Number(form.targetGrade),
      targetAcademicYearId: form.targetAcademicYearId || null,
      source: form.source,
      ownerId: form.ownerId || null,
      sourceDetail: form.sourceDetail.trim(),
      currentSchool: form.currentSchool.trim(),
      direction: form.direction.trim(),
    })
    toast.success(t('leads.profile.saved'))
    emit('saved', updated)
  } catch (err) {
    if (
      !applyServerErrors(err, (m) => (errors.value = m), ['childFullName', 'phone', 'birthDate'])
    ) {
      toast.error(detailedErrorMessage(err, t))
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <BaseModal :open="open" :title="t('leads.profile.editTitle')" size="lg" @close="emit('close')">
    <form id="lead-edit-form" novalidate @submit.prevent="save">
      <LeadFormFields
        :form="form"
        :errors="errors"
        :owner-options="ownerOptions"
        :year-options="yearOptions"
      />
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="saving" @click="emit('close')">
        {{ t('common.cancel') }}
      </BaseButton>
      <BaseButton type="submit" form="lead-edit-form" :loading="saving">
        {{ t('common.save') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
