<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { academicYearsApi } from '@/api/academicYears.api'
import type { LeadWaitlist } from '@/api/leads.api'
import type { AcademicYear } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import type { SelectOption } from '@/components/ui/BaseSelect.vue'

/** Kutish ro'yxatiga qo'shish / o'zgartirish / olib tashlash (sinf + o'quv yili) */
const props = defineProps<{
  open: boolean
  leadName: string
  waitlist: LeadWaitlist | null
  defaultGrade: number | null
  defaultYearId: string | null
  loading?: boolean
}>()
const emit = defineEmits<{
  close: []
  save: [payload: { grade: number; academicYearId: string }]
  remove: []
}>()

const { t } = useI18n()
const years = ref<AcademicYear[]>([])
const grade = ref('')
const yearId = ref('')
const showError = ref(false)

watch(
  () => props.open,
  async (o) => {
    if (!o) return
    showError.value = false
    grade.value =
      props.waitlist !== null
        ? String(props.waitlist.grade)
        : props.defaultGrade !== null
          ? String(props.defaultGrade)
          : ''
    yearId.value = props.waitlist?.academicYearId ?? props.defaultYearId ?? ''
    try {
      years.value = (await academicYearsApi.list()).items
    } catch {
      years.value = []
    }
    if (!yearId.value) yearId.value = years.value.find((y) => y.isActive)?.id ?? ''
  },
  { immediate: true },
)

const gradeOptions = computed<SelectOption[]>(() => [
  { value: '0', label: t('leads.gradePrep') },
  ...Array.from({ length: 11 }, (_, i) => ({
    value: String(i + 1),
    label: t('leads.grade', { n: i + 1 }),
  })),
])
const yearOptions = computed<SelectOption[]>(() =>
  years.value.map((y) => ({ value: y.id, label: y.name })),
)

function submit() {
  if (grade.value === '' || !yearId.value) {
    showError.value = true
    return
  }
  emit('save', { grade: Number(grade.value), academicYearId: yearId.value })
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('leads.waitlist.modalTitle')"
    :description="leadName"
    size="sm"
    @close="emit('close')"
  >
    <form id="waitlist-form" class="space-y-4" novalidate @submit.prevent="submit">
      <p class="text-[13px] text-fg-muted">{{ t('leads.waitlist.hint') }}</p>
      <BaseSelect
        v-model="grade"
        :label="t('leads.waitlist.grade')"
        :options="gradeOptions"
        :error="showError && grade === '' ? t('leads.form.required') : ''"
        required
      />
      <BaseSelect
        v-model="yearId"
        :label="t('leads.waitlist.year')"
        :options="yearOptions"
        :error="showError && !yearId ? t('leads.form.required') : ''"
        required
      />
    </form>
    <template #footer>
      <BaseButton
        v-if="waitlist"
        class="mr-auto"
        variant="danger"
        :disabled="loading"
        data-testid="waitlist-remove"
        @click="emit('remove')"
      >
        {{ t('leads.waitlist.remove') }}
      </BaseButton>
      <BaseButton variant="secondary" :disabled="loading" @click="emit('close')">
        {{ t('common.cancel') }}
      </BaseButton>
      <BaseButton type="submit" form="waitlist-form" :loading="loading" data-testid="waitlist-save">
        {{ waitlist ? t('common.save') : t('leads.waitlist.add') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
