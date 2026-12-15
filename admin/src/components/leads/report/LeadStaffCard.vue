<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { StaffReportRow } from '@/api/leadReports.api'
import { num1, pctText } from '@/utils/leadReport'

defineProps<{ staff: StaffReportRow[] }>()
const { t } = useI18n()

/** Birinchi aloqagacha o'rtacha soat shu qiymatdan oshsa ogohlantiriladi */
const SLOW_HOURS = 24
const hours = (v: number | null) =>
  v === null ? '—' : t('leads.report.staff.hours', { n: num1(v) })
</script>

<template>
  <section
    class="rounded-xl border border-border bg-surface p-4"
    :aria-label="t('leads.report.staff.title')"
    data-testid="staff-card"
  >
    <h2 class="text-base font-semibold text-fg">{{ t('leads.report.staff.title') }}</h2>
    <p class="mb-3 mt-1 text-[13px] text-fg-muted" data-testid="staff-hint">
      {{ t('leads.report.staff.hint') }}
    </p>
    <p
      v-if="staff.length === 0"
      class="rounded-lg bg-surface-muted px-3 py-6 text-center text-sm text-fg-muted"
      data-testid="staff-empty"
    >
      {{ t('leads.report.staff.empty') }}
    </p>
    <div v-else class="overflow-x-auto">
      <table class="w-full min-w-[560px] text-sm">
        <thead>
          <tr class="border-b border-border text-left text-[13px] text-fg-muted">
            <th scope="col" class="py-2 pr-3 font-medium">{{ t('leads.report.staff.name') }}</th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              {{ t('leads.report.staff.assigned') }}
            </th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              {{ t('leads.report.staff.firstContact') }}
            </th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              {{ t('leads.report.staff.overdue') }}
            </th>
            <th scope="col" class="px-2 py-2 text-right font-medium">
              {{ t('leads.report.staff.won') }}
            </th>
            <th scope="col" class="py-2 pl-2 text-right font-medium">
              {{ t('leads.report.staff.conversion') }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr v-for="s in staff" :key="s.ownerId ?? '_none'" data-testid="staff-row">
            <th scope="row" class="py-2 pr-3 text-left font-medium text-fg">
              {{ s.fullName ?? t('leads.report.staff.unassigned') }}
            </th>
            <td class="px-2 py-2 text-right tabular-nums">{{ s.assigned }}</td>
            <td
              class="whitespace-nowrap px-2 py-2 text-right tabular-nums"
              :class="
                s.avgFirstContactHours !== null && s.avgFirstContactHours > SLOW_HOURS
                  ? 'font-semibold text-warning'
                  : ''
              "
            >
              {{ hours(s.avgFirstContactHours) }}
              <span
                v-if="s.avgFirstContactHours !== null && s.avgFirstContactHours > SLOW_HOURS"
                :title="t('leads.report.staff.slow')"
              >
                ⚠<span class="sr-only">{{ t('leads.report.staff.slow') }}</span>
              </span>
            </td>
            <td
              class="px-2 py-2 text-right tabular-nums"
              :class="s.overdueTasks > 0 ? 'font-semibold text-danger' : ''"
            >
              {{ s.overdueTasks }}
            </td>
            <td class="px-2 py-2 text-right tabular-nums">{{ s.won }}</td>
            <td class="py-2 pl-2 text-right tabular-nums">{{ pctText(s.conversionPercent) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
