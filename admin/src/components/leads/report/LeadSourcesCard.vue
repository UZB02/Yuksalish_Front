<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'
import type { LeadReport } from '@/api/leadReports.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import { num1, pctText } from '@/utils/leadReport'
import { formatSom } from '@/utils/money'

defineProps<{ sources: LeadReport['sources']; canCost: boolean }>()
const emit = defineEmits<{ cost: [] }>()
const { t } = useI18n()

const som = (v: number | null) => (v === null ? '—' : formatSom(v))
const days = (v: number | null) =>
  v === null ? '—' : t('leads.report.sources.days', { n: num1(v) })
const sourceLabel = (s: string) => {
  const k = `leads.sources.${s}`
  return t(k) === k ? s : t(k)
}
</script>

<template>
  <section
    class="rounded-xl border border-border bg-surface p-4"
    :aria-label="t('leads.report.sources.title')"
    data-testid="sources-card"
  >
    <div class="mb-1 flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-base font-semibold text-fg">{{ t('leads.report.sources.title') }}</h2>
      <BaseButton
        v-if="canCost"
        size="sm"
        variant="secondary"
        data-testid="cost-open"
        @click="emit('cost')"
      >
        <Plus class="h-4 w-4" aria-hidden="true" />{{ t('leads.report.cost.button') }}
      </BaseButton>
    </div>
    <p class="mb-3 text-[13px] text-fg-muted" data-testid="sources-hint">
      {{ t('leads.report.sources.hint') }}
    </p>
    <p
      v-if="sources.rows.length === 0"
      class="rounded-lg bg-surface-muted px-3 py-6 text-center text-sm text-fg-muted"
      data-testid="sources-empty"
    >
      {{ t('leads.report.sources.empty') }}
    </p>
    <div v-else class="overflow-x-auto">
      <table class="w-full min-w-[720px] text-sm">
        <thead>
          <tr class="border-b border-border text-left text-[13px] text-fg-muted">
            <th scope="col" class="py-2 pr-3 font-medium">
              {{ t('leads.report.sources.source') }}
            </th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              {{ t('leads.report.sources.leads') }}
            </th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              {{ t('leads.report.sources.won') }}
            </th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              {{ t('leads.report.sources.conversion') }}
            </th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              {{ t('leads.report.sources.cost') }}
            </th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              {{ t('leads.report.sources.perLead') }}
            </th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              {{ t('leads.report.sources.perStudent') }}
            </th>
            <th scope="col" class="py-2 pl-2 text-right font-medium">
              {{ t('leads.report.sources.avgDays') }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr v-for="r in sources.rows" :key="r.source" :data-testid="`source-row-${r.source}`">
            <th scope="row" class="py-2 pr-3 text-left font-medium text-fg">
              {{ sourceLabel(r.source) }}
            </th>
            <td class="px-2 py-2 text-right tabular-nums">{{ r.leads }}</td>
            <td class="px-2 py-2 text-right tabular-nums">{{ r.won }}</td>
            <td class="px-2 py-2 text-right tabular-nums">{{ pctText(r.conversionPercent) }}</td>
            <td class="whitespace-nowrap px-2 py-2 text-right tabular-nums">{{ som(r.cost) }}</td>
            <td class="whitespace-nowrap px-2 py-2 text-right tabular-nums">
              {{ som(r.costPerLead) }}
            </td>
            <td class="whitespace-nowrap px-2 py-2 text-right tabular-nums">
              {{ som(r.costPerStudent) }}
            </td>
            <td class="whitespace-nowrap py-2 pl-2 text-right tabular-nums">
              {{ days(r.avgAdmissionDays) }}
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr class="border-t border-border font-semibold" data-testid="sources-total">
            <th scope="row" class="py-2 pr-3 text-left">{{ t('leads.report.sources.total') }}</th>
            <td class="px-2 py-2 text-right tabular-nums">{{ sources.total.leads }}</td>
            <td class="px-2 py-2 text-right tabular-nums">{{ sources.total.won }}</td>
            <td class="px-2 py-2 text-right tabular-nums">
              {{ pctText(sources.total.conversionPercent) }}
            </td>
            <td class="whitespace-nowrap px-2 py-2 text-right tabular-nums">
              {{ som(sources.total.cost) }}
            </td>
            <td class="whitespace-nowrap px-2 py-2 text-right tabular-nums">
              {{ som(sources.total.costPerLead) }}
            </td>
            <td class="whitespace-nowrap px-2 py-2 text-right tabular-nums">
              {{ som(sources.total.costPerStudent) }}
            </td>
            <td class="whitespace-nowrap py-2 pl-2 text-right tabular-nums">
              {{ days(sources.total.avgAdmissionDays) }}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  </section>
</template>
