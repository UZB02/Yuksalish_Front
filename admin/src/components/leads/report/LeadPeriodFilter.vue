<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseSelect, { type SelectOption } from '@/components/ui/BaseSelect.vue'
import type { ReportPeriodKey } from '@/utils/leadReport'

/** Davr tanlovi: 30 / 90 kun, o'quv yili (ixtiyoriy), ixtiyoriy oraliq. */
const props = defineProps<{
  withYear: boolean
  /** Davr xatosi kodi (resolvePeriod) yoki null */
  error: string | null
}>()
const preset = defineModel<ReportPeriodKey>('preset', { required: true })
const from = defineModel<string>('from', { required: true })
const to = defineModel<string>('to', { required: true })
const { t } = useI18n()

const options = computed<SelectOption[]>(() => {
  const keys: ReportPeriodKey[] = props.withYear
    ? ['30', '90', 'year', 'custom']
    : ['30', '90', 'custom']
  return keys.map((k) => ({ value: k, label: t(`leads.report.period.${k}`) }))
})
</script>

<template>
  <div class="flex flex-wrap items-end gap-2">
    <BaseSelect
      :model-value="preset"
      :options="options"
      :aria-label="t('leads.report.filters.period')"
      class="w-44"
      data-testid="period-select"
      @update:model-value="preset = $event as ReportPeriodKey"
    />
    <template v-if="preset === 'custom'">
      <BaseInput
        v-model="from"
        type="date"
        :aria-label="t('leads.report.period.from')"
        class="w-40"
        data-testid="period-from"
      />
      <BaseInput
        v-model="to"
        type="date"
        :aria-label="t('leads.report.period.to')"
        class="w-40"
        data-testid="period-to"
      />
    </template>
  </div>
  <p
    v-if="error && (preset !== 'custom' || (from && to))"
    class="basis-full text-[13px] text-danger"
    role="alert"
    data-testid="period-error"
  >
    {{ t(`leads.report.period.err.${error}`) }}
  </p>
</template>
