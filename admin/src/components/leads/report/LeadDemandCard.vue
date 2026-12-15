<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { DemandRow } from '@/api/leadReports.api'

defineProps<{ demand: DemandRow[] }>()
const { t } = useI18n()
const gradeLabel = (g: number | null) =>
  g === null
    ? t('leads.report.demand.noGrade')
    : g === 0
      ? t('leads.gradePrep')
      : t('leads.grade', { n: g })
</script>

<template>
  <section
    class="rounded-xl border border-border bg-surface p-4"
    :aria-label="t('leads.report.demand.title')"
    data-testid="demand-card"
  >
    <h2 class="text-base font-semibold text-fg">{{ t('leads.report.demand.title') }}</h2>
    <p class="mb-3 mt-1 text-[13px] text-fg-muted" data-testid="demand-hint">
      {{ t('leads.report.demand.hint') }}
    </p>
    <p
      v-if="demand.length === 0"
      class="rounded-lg bg-surface-muted px-3 py-6 text-center text-sm text-fg-muted"
      data-testid="demand-empty"
    >
      {{ t('leads.report.demand.empty') }}
    </p>
    <div v-else class="overflow-x-auto">
      <table class="w-full min-w-[320px] text-sm">
        <thead>
          <tr class="border-b border-border text-left text-[13px] text-fg-muted">
            <th scope="col" class="py-2 pr-3 font-medium">{{ t('leads.report.demand.grade') }}</th>
            <th scope="col" class="px-2 py-2 font-medium">
              {{ t('leads.report.demand.direction') }}
            </th>
            <th scope="col" class="py-2 pl-2 text-right font-medium">
              {{ t('leads.report.demand.count') }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr
            v-for="(d, i) in demand"
            :key="`${d.grade}-${d.direction}-${i}`"
            data-testid="demand-row"
          >
            <th scope="row" class="py-2 pr-3 text-left font-medium text-fg">
              {{ gradeLabel(d.grade) }}
            </th>
            <td class="px-2 py-2 text-fg-muted">{{ d.direction ?? '—' }}</td>
            <td class="py-2 pl-2 text-right tabular-nums">{{ d.count }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
