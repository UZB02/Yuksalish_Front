<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { leadReportsApi, type ReportPlan } from '@/api/leadReports.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useToast } from '@/composables/useToast'
import { detailedErrorMessage } from '@/utils/errors'

/** Qabul rejasi (faqat superadmin): har sinf uchun reja soni (0..10 000). */
const props = defineProps<{ open: boolean; plan: ReportPlan }>()
const emit = defineEmits<{ close: []; saved: [] }>()

const MAX_TARGET = 10_000
const { t } = useI18n()
const toast = useToast()
const values = ref<string[]>(Array(12).fill(''))
const saving = ref(false)
const submitted = ref(false)

watch(
  () => props.open,
  (o) => {
    if (!o) return
    values.value = Array.from({ length: 12 }, (_, g) =>
      String(props.plan.rows.find((r) => r.grade === g)?.target ?? 0),
    )
    submitted.value = false
  },
  { immediate: true },
)

const gradeLabel = (g: number) => (g === 0 ? t('leads.gradePrep') : t('leads.grade', { n: g }))
function invalid(v: string): boolean {
  if (!/^\d+$/.test(v.trim())) return true
  return Number(v) > MAX_TARGET
}
const hasError = computed(() => values.value.some(invalid))
const total = computed(() => values.value.reduce((a, v) => a + (invalid(v) ? 0 : Number(v)), 0))

async function save() {
  submitted.value = true
  const year = props.plan.academicYear
  if (!year || hasError.value) return
  saving.value = true
  try {
    await leadReportsApi.saveTargets({
      academicYearId: year.id,
      items: values.value.map((v, grade) => ({ grade, targetCount: Number(v) })),
    })
    toast.success(t('leads.report.targets.saved'))
    emit('saved')
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('leads.report.targets.title', { year: plan.academicYear?.name ?? '' })"
    :description="t('leads.report.targets.hint')"
    size="lg"
    persistent
    @close="emit('close')"
  >
    <form id="targets-form" novalidate @submit.prevent="save">
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <BaseInput
          v-for="(_, g) in values"
          :key="g"
          v-model="values[g]"
          type="number"
          inputmode="numeric"
          min="0"
          :max="MAX_TARGET"
          :label="gradeLabel(g)"
          :error="
            submitted && invalid(values[g]!)
              ? t('leads.report.targets.invalid', { max: MAX_TARGET })
              : undefined
          "
          :data-testid="`target-${g}`"
        />
      </div>
      <p class="mt-3 text-sm text-fg-muted" data-testid="targets-total">
        {{ t('leads.report.targets.total', { n: total }) }}
      </p>
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="saving" @click="emit('close')">
        {{ t('common.cancel') }}
      </BaseButton>
      <BaseButton type="submit" form="targets-form" :loading="saving" data-testid="targets-save">
        {{ t('common.save') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
