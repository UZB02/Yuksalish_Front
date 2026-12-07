<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { financeApi, type ClassesReport, type ClassReportRow } from '@/api/finance.api'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import BaseTable, { type TableColumn } from '@/components/ui/BaseTable.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useAcademicYearLookup } from '@/composables/useLookups'
import { useReportData } from '@/composables/useReportData'
import { formatRate } from '@/utils/debtors'
import { formatSom } from '@/utils/money'
import ReportExcelButton from './ReportExcelButton.vue'
import ReportKpis, { type Kpi } from './ReportKpis.vue'

const { t } = useI18n()
const years = useAcademicYearLookup()
const yearId = ref('')
const report = useReportData<ClassesReport>(() =>
  financeApi.classesReport(yearId.value || undefined),
)
const data = report.data

async function load() {
  const res = await report.load()
  if (res && !yearId.value) yearId.value = res.academicYearId
}
onMounted(() => {
  void years.load()
  void load()
})
function onYear(v: string | null) {
  yearId.value = v ?? ''
  void load()
}
const yearOptions = computed(() => years.items.value.map((y) => ({ value: y.id, label: y.name })))
const som = (n: number) => `${formatSom(n)} ${t('finance.money.unit')}`

type Row = ClassReportRow & { id: string; isTotal?: boolean }
const rows = computed<Row[]>(() => {
  const d = data.value
  if (!d) return []
  const list: Row[] = d.classes.map((c) => ({
    ...c,
    id: c.classId ?? 'none',
    className: c.classId ? c.className : t('finance.reports.classes.noClass'),
  }))
  if (list.length) {
    list.push({
      ...d.totals,
      classId: null,
      className: t('finance.reports.total'),
      id: 'total',
      isTotal: true,
    })
  }
  return list
})

const kpis = computed<Kpi[]>(() => {
  const tot = data.value?.totals
  if (!tot) return []
  return [
    { key: 'charged', label: t('finance.reports.classes.kpiCharged'), value: som(tot.charged) },
    { key: 'paid', label: t('finance.reports.classes.kpiPaid'), value: som(tot.paid) },
    {
      key: 'debt',
      label: t('finance.reports.classes.kpiDebt'),
      value: som(tot.debt),
      sub: t('finance.reports.classes.kpiDebtSub', { sum: formatSom(tot.overdue) }),
      tone: 'danger',
    },
    {
      key: 'rate',
      label: t('finance.reports.classes.kpiRate'),
      value: formatRate(tot.collectionRate),
      sub: t('finance.reports.classes.kpiRateSub', { n: tot.studentsCount }),
    },
  ]
})

const columns = computed<TableColumn[]>(() => [
  { key: 'className', label: t('finance.reports.classes.colClass') },
  { key: 'studentsCount', label: t('finance.reports.classes.colStudents'), align: 'right' },
  { key: 'charged', label: t('finance.reports.classes.colCharged'), align: 'right' },
  { key: 'discount', label: t('finance.reports.classes.colDiscount'), align: 'right' },
  { key: 'paid', label: t('finance.reports.classes.colPaid'), align: 'right' },
  { key: 'debt', label: t('finance.reports.classes.colDebt'), align: 'right' },
  { key: 'overdue', label: t('finance.reports.classes.colOverdue'), align: 'right' },
  { key: 'advance', label: t('finance.reports.classes.colAdvance'), align: 'right' },
  { key: 'collectionRate', label: t('finance.reports.classes.colRate'), align: 'right' },
])
const moneyKeys = ['charged', 'discount', 'paid', 'overdue', 'advance'] as const
</script>

<template>
  <section :aria-label="t('finance.reports.tabs.classes')">
    <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div class="w-48">
        <BaseSelect
          :model-value="yearId"
          :options="yearOptions"
          :label="t('finance.reports.year')"
          data-testid="classes-year"
          @update:model-value="onYear"
        />
      </div>
      <ReportExcelButton
        url="/finance/reports/classes"
        :params="{ academicYearId: yearId || undefined }"
        fallback-name="sinflar-hisoboti.xlsx"
        :disabled="!data"
      />
    </div>

    <EmptyState
      v-if="report.error.value"
      :title="t('finance.reports.loadFailed')"
      :description="report.error.value"
    />
    <p v-else-if="report.loading.value && !data" class="py-10 text-center text-sm text-fg-muted">
      {{ t('finance.reports.loading') }}
    </p>
    <template v-else-if="data">
      <ReportKpis :items="kpis" />
      <EmptyState v-if="data.classes.length === 0" :title="t('finance.reports.classes.empty')" />
      <div v-else class="rounded-xl border border-border bg-surface shadow-card">
        <BaseTable
          :columns="columns"
          :rows="rows"
          :loading="report.loading.value"
          :caption="t('finance.reports.tabs.classes')"
        >
          <template #cell-className="{ row }">
            <span
              class="whitespace-nowrap"
              :class="row.isTotal ? 'font-semibold' : row.classId ? 'font-medium' : 'text-fg-muted'"
            >
              {{ row.className }}
            </span>
          </template>
          <template #cell-studentsCount="{ row }">
            <span class="tabular-nums" :class="row.isTotal ? 'font-semibold' : ''">
              {{ row.studentsCount }}
            </span>
          </template>
          <template v-for="k in moneyKeys" :key="k" #[`cell-${k}`]="{ row }">
            <span class="tabular-nums" :class="row.isTotal ? 'font-semibold' : ''">
              {{ formatSom(row[k]) }}
            </span>
          </template>
          <template #cell-debt="{ row }">
            <span
              class="tabular-nums"
              :class="[row.isTotal ? 'font-semibold' : '', row.debt > 0 ? 'text-danger' : '']"
            >
              {{ formatSom(row.debt) }}
            </span>
          </template>
          <template #cell-collectionRate="{ row }">
            <span class="tabular-nums" :class="row.isTotal ? 'font-semibold' : ''">
              {{ formatRate(row.collectionRate) }}
            </span>
          </template>
        </BaseTable>
      </div>
      <p class="mt-3 text-xs text-fg-muted">{{ t('finance.reports.classes.footnote') }}</p>
    </template>
  </section>
</template>
