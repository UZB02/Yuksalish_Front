<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ClipboardCheck } from 'lucide-vue-next'
import type { LeadAssessment } from '@/api/leads.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import { formatDate } from '@/utils/format'
import { assessmentPercent } from '@/utils/leads'

/** Kirish imtihoni bloki (maket 4): yozish / natija (foiz, ball, sana, o'tdi-o'tmadi) */
const props = defineProps<{
  candidateId: string | null
  assessment: LeadAssessment | null
  canManage: boolean
  /** Lid yopiq (qabul qilingan/rad etilgan): yangi yozish taklif qilinmaydi */
  closed: boolean
}>()
const emit = defineEmits<{ enroll: [] }>()

const { t } = useI18n()
const percent = computed(() => (props.assessment ? assessmentPercent(props.assessment) : null))
</script>

<template>
  <section class="rounded-xl border border-border bg-surface p-4" data-testid="exam-card">
    <div class="mb-2 flex items-center justify-between gap-2">
      <h2 class="text-sm font-semibold text-fg">{{ t('leads.exam.title') }}</h2>
      <span
        v-if="assessment && assessment.passed !== null"
        class="rounded-full px-2.5 py-0.5 text-[13px] font-medium"
        :class="assessment.passed ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'"
        data-testid="exam-passed"
        >{{ assessment.passed ? t('leads.exam.passed') : t('leads.exam.failed') }}</span
      >
    </div>

    <div v-if="assessment" class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <b
        class="text-2xl"
        :class="
          assessment.passed === false
            ? 'text-danger'
            : assessment.passed
              ? 'text-success'
              : 'text-fg'
        "
        data-testid="exam-percent"
        >{{ percent === null ? '—' : `${percent}%` }}</b
      >
      <span class="text-sm text-fg" data-testid="exam-score"
        >{{ assessment.score }} / {{ assessment.maxScore }}</span
      >
      <span class="text-[13px] text-fg-muted">{{ formatDate(assessment.at) }}</span>
    </div>
    <p
      v-else-if="candidateId"
      class="flex items-center gap-2 text-sm text-fg-muted"
      data-testid="exam-waiting"
    >
      <ClipboardCheck class="h-4 w-4 shrink-0" aria-hidden="true" />{{ t('leads.exam.waiting') }}
    </p>
    <p v-else class="text-[13px] text-fg-muted">{{ t('leads.exam.none') }}</p>

    <BaseButton
      v-if="canManage && !candidateId && !closed"
      class="mt-3"
      size="sm"
      variant="secondary"
      data-testid="exam-enroll"
      @click="emit('enroll')"
    >
      {{ t('leads.exam.enroll') }}
    </BaseButton>
  </section>
</template>
