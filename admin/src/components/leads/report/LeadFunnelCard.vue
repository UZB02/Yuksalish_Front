<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { LostReasonRow, ReportFunnel } from '@/api/leadReports.api'
import { barWidth, pctText } from '@/utils/leadReport'

defineProps<{ funnel: ReportFunnel; lostReasons: LostReasonRow[] }>()
const { t } = useI18n()
</script>

<template>
  <section
    class="rounded-xl border border-border bg-surface p-4"
    :aria-label="t('leads.report.funnel.title')"
    data-testid="funnel-card"
  >
    <h2 class="text-base font-semibold text-fg">
      {{ t('leads.report.funnel.title') }}
      <span class="text-[13px] font-normal text-fg-muted" data-testid="funnel-total">
        {{ t('leads.report.funnel.total', { n: funnel.total }) }}
      </span>
    </h2>
    <p class="mb-3 mt-1 text-[13px] text-fg-muted" data-testid="funnel-hint">
      {{ t('leads.report.funnel.hint') }}
    </p>

    <p
      v-if="funnel.total === 0"
      class="rounded-lg bg-surface-muted px-3 py-6 text-center text-sm text-fg-muted"
      data-testid="funnel-empty"
    >
      {{ t('leads.report.funnel.empty') }}
    </p>
    <template v-else>
      <ul class="space-y-2" data-testid="funnel-stages">
        <li
          v-for="(s, i) in funnel.stages"
          :key="s.stage"
          class="grid grid-cols-[7.5rem_1fr] items-center gap-2 text-sm sm:grid-cols-[9.5rem_1fr]"
          :data-testid="`funnel-${s.stage}`"
        >
          <span class="text-fg-muted">{{ t(`leads.stages.${s.stage}`) }}</span>
          <div class="h-7 rounded bg-surface-muted">
            <div
              class="flex h-full min-w-fit items-center rounded px-2 text-[13px] font-medium text-white"
              :class="s.stage === 'won' ? 'bg-success' : 'bg-primary-600'"
              :style="{ width: barWidth(s.ofTotalPercent) }"
            >
              <span class="whitespace-nowrap tabular-nums">
                {{ s.reached }}<template v-if="i > 0"> · {{ pctText(s.fromPrevPercent) }}</template>
              </span>
            </div>
          </div>
        </li>
      </ul>
      <p class="mt-3 text-[13px] text-fg-muted" data-testid="funnel-summary">
        {{
          t('leads.report.funnel.summary', {
            won: funnel.won,
            lost: funnel.lost,
            open: funnel.open,
            conv: pctText(funnel.conversionPercent),
          })
        }}
      </p>
    </template>

    <h3 class="mb-1 mt-4 text-sm font-semibold text-fg">{{ t('leads.report.lost.title') }}</h3>
    <p class="mb-2 text-[13px] text-fg-muted">{{ t('leads.report.lost.hint') }}</p>
    <p v-if="lostReasons.length === 0" class="text-[13px] text-fg-muted" data-testid="lost-empty">
      {{ t('leads.report.lost.empty') }}
    </p>
    <ul v-else class="space-y-1.5" data-testid="lost-list">
      <li
        v-for="r in lostReasons"
        :key="r.reason ?? '_none'"
        class="flex items-center gap-2 text-sm"
        data-testid="lost-row"
      >
        <span class="min-w-0 flex-1 truncate text-fg">{{
          r.reason ?? t('leads.report.lost.noReason')
        }}</span>
        <div class="h-1.5 w-20 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
          <div
            class="h-full rounded-full bg-warning"
            :style="{ width: barWidth(r.sharePercent) }"
          />
        </div>
        <span class="w-24 text-right tabular-nums text-fg-muted">
          {{ pctText(r.sharePercent) }} · {{ r.count }}
        </span>
      </li>
    </ul>
  </section>
</template>
