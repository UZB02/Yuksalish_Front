<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { MonthRow, MonthStatus, StudentMonths } from '@/api/finance.api'
import { monthShort } from '@/utils/financeFormat'
import { formatSom } from '@/utils/money'

/** Oylar chizig'i: to'langan yashil, joriy indigo, qarz qizil, qisman sariq, kelgusi kulrang + izoh (legend). */
defineProps<{ data: StudentMonths }>()
const { t } = useI18n()

const TONE: Record<MonthStatus, string> = {
  paid: 'border-success/40 bg-success-soft text-success',
  partial: 'border-warning/40 bg-warning-soft text-warning',
  debt: 'border-danger/40 bg-danger-soft text-danger',
  current: 'border-primary-500/50 bg-primary-100 text-primary-700',
  future: 'border-border bg-surface-muted text-fg-muted',
  none: 'border-dashed border-border bg-surface text-fg-muted',
}
const LEGEND: MonthStatus[] = ['paid', 'current', 'partial', 'debt', 'future']

const title = (m: MonthRow, label: string) =>
  `${monthShort(m.period)} ${m.period.slice(0, 4)}: ${label} — ${formatSom(m.paid)} / ${formatSom(m.due)}`
</script>

<template>
  <div>
    <ul class="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-9" data-testid="months-strip">
      <li
        v-if="data.opening"
        class="rounded-lg border px-2 py-2 text-center text-xs"
        :class="data.opening.paid >= data.opening.due ? TONE.paid : TONE.debt"
        :title="`${t('finance.student.opening')}: ${formatSom(data.opening.paid)} / ${formatSom(data.opening.due)}`"
        data-testid="month-opening"
      >
        <b class="block text-sm">{{ t('finance.student.openingShort') }}</b>
        {{
          data.opening.paid >= data.opening.due
            ? t('finance.months.paid')
            : t('finance.months.debt')
        }}
      </li>
      <li
        v-for="m in data.months"
        :key="m.period"
        class="rounded-lg border px-2 py-2 text-center text-xs"
        :class="TONE[m.status]"
        :title="title(m, t(`finance.months.${m.status}`))"
        :data-status="m.status"
        data-testid="month-cell"
      >
        <b class="block text-sm">{{ monthShort(m.period) }}</b>
        {{ t(`finance.months.${m.status}`) }}
      </li>
    </ul>
    <ul class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-muted" aria-label="legend">
      <li v-for="s in LEGEND" :key="s" class="inline-flex items-center gap-1.5">
        <span class="h-2.5 w-2.5 rounded-sm border" :class="TONE[s]" aria-hidden="true" />
        {{ t(`finance.months.${s}`) }}
      </li>
    </ul>
  </div>
</template>
