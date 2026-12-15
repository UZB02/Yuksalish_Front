<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Pencil } from 'lucide-vue-next'
import type { ReportPlan } from '@/api/leadReports.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import { barWidth, fulfilmentTone, pctText } from '@/utils/leadReport'

const props = defineProps<{ plan: ReportPlan; canEdit: boolean }>()
const emit = defineEmits<{ edit: [] }>()
const { t } = useI18n()

/** Ma'lumoti bor sinflar (bo'sh qatorlar jadvalni uzaytirmasin) */
const rows = computed(() =>
  props.plan.rows.filter((r) => r.target || r.admitted || r.contract || r.open || r.waitlist),
)
const gradeLabel = (g: number) => (g === 0 ? t('leads.gradePrep') : t('leads.grade', { n: g }))
function seatsText(s: ReportPlan['rows'][number]['seats']): string {
  if (!s) return '—'
  return s.unlimited ? t('leads.report.plan.unlimited') : String(s.free)
}
</script>

<template>
  <section
    class="rounded-xl border border-border bg-surface p-4"
    :aria-label="t('leads.report.plan.title')"
    data-testid="plan-card"
  >
    <div class="mb-1 flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-base font-semibold text-fg">
        {{ t('leads.report.plan.title') }}
        <span v-if="plan.academicYear" class="font-normal text-fg-muted" data-testid="plan-year">
          · {{ plan.academicYear.name }}
        </span>
      </h2>
      <BaseButton
        v-if="canEdit"
        size="sm"
        variant="secondary"
        data-testid="plan-edit"
        @click="emit('edit')"
      >
        <Pencil class="h-4 w-4" aria-hidden="true" />{{ t('leads.report.plan.edit') }}
      </BaseButton>
    </div>
    <p class="mb-3 text-[13px] text-fg-muted" data-testid="plan-hint">
      {{ t('leads.report.plan.hint') }}
    </p>

    <p
      v-if="!plan.academicYear"
      class="rounded-lg bg-surface-muted px-3 py-6 text-center text-sm text-fg-muted"
      data-testid="plan-no-year"
    >
      {{ t('leads.report.plan.noYear') }}
    </p>
    <p
      v-else-if="rows.length === 0"
      class="rounded-lg bg-surface-muted px-3 py-6 text-center text-sm text-fg-muted"
      data-testid="plan-empty"
    >
      {{ t('leads.report.plan.empty') }}
      <template v-if="canEdit">{{ t('leads.report.plan.emptyHint') }}</template>
    </p>
    <div v-else class="overflow-x-auto">
      <table class="w-full min-w-[640px] text-sm">
        <thead>
          <tr class="border-b border-border text-left text-[13px] text-fg-muted">
            <th scope="col" class="py-2 pr-3 font-medium">{{ t('leads.report.plan.grade') }}</th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              {{ t('leads.report.plan.target') }}
            </th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              {{ t('leads.report.plan.admitted') }}
            </th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              {{ t('leads.report.plan.contract') }}
            </th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              {{ t('leads.report.plan.open') }}
            </th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              {{ t('leads.report.plan.waitlist') }}
            </th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              {{ t('leads.report.plan.seats') }}
            </th>
            <th scope="col" class="w-40 py-2 pl-3 font-medium">
              {{ t('leads.report.plan.fulfilment') }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr v-for="r in rows" :key="r.grade" :data-testid="`plan-row-${r.grade}`">
            <th scope="row" class="py-2 pr-3 text-left font-medium text-fg">
              {{ gradeLabel(r.grade) }}
            </th>
            <td class="px-2 py-2 text-right tabular-nums">{{ r.target }}</td>
            <td class="px-2 py-2 text-right tabular-nums">{{ r.admitted }}</td>
            <td class="px-2 py-2 text-right tabular-nums">{{ r.contract }}</td>
            <td class="px-2 py-2 text-right tabular-nums">{{ r.open }}</td>
            <td class="px-2 py-2 text-right tabular-nums" :class="r.waitlist ? 'text-warning' : ''">
              {{ r.waitlist || '—' }}
            </td>
            <td class="px-2 py-2 text-right tabular-nums">{{ seatsText(r.seats) }}</td>
            <td class="py-2 pl-3">
              <div class="flex items-center gap-2">
                <div
                  class="h-1.5 w-20 overflow-hidden rounded-full bg-surface-muted"
                  role="progressbar"
                  :aria-valuenow="Math.min(100, r.fulfilmentPercent ?? 0)"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  :aria-label="t('leads.report.plan.fulfilmentOf', { grade: gradeLabel(r.grade) })"
                >
                  <div
                    class="h-full rounded-full"
                    :class="fulfilmentTone(r.fulfilmentPercent)"
                    :style="{ width: barWidth(r.fulfilmentPercent) }"
                  />
                </div>
                <span class="tabular-nums">{{ pctText(r.fulfilmentPercent) }}</span>
              </div>
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr class="border-t border-border font-semibold" data-testid="plan-total">
            <th scope="row" class="py-2 pr-3 text-left">{{ t('leads.report.plan.total') }}</th>
            <td class="px-2 py-2 text-right tabular-nums">{{ plan.total.target }}</td>
            <td class="px-2 py-2 text-right tabular-nums">{{ plan.total.admitted }}</td>
            <td class="px-2 py-2 text-right tabular-nums">{{ plan.total.contract }}</td>
            <td class="px-2 py-2 text-right tabular-nums">{{ plan.total.open }}</td>
            <td class="px-2 py-2 text-right tabular-nums">{{ plan.total.waitlist || '—' }}</td>
            <td class="px-2 py-2" />
            <td class="py-2 pl-3 tabular-nums">{{ pctText(plan.total.fulfilmentPercent) }}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  </section>
</template>
