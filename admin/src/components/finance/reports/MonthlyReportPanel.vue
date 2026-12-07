<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { financeApi, type MonthlyReport, type MonthlyRow } from '@/api/finance.api'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseTable, { type TableColumn } from '@/components/ui/BaseTable.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useReportData } from '@/composables/useReportData'
import { monthFull } from '@/utils/financeFormat'
import { formatSom, formatSignedSom } from '@/utils/money'
import ReportExcelButton from './ReportExcelButton.vue'
import ReportKpis, { type Kpi } from './ReportKpis.vue'

const { t } = useI18n()
// Bo'sh bo'lsa backend faol o'quv yilini oladi; javobdan keyin maydonlar to'ldiriladi
const from = ref('')
const to = ref('')
const report = useReportData<MonthlyReport>(() =>
  financeApi.monthlyReport({ from: from.value || undefined, to: to.value || undefined }),
)
const data = report.data

async function load() {
  const res = await report.load()
  if (res) {
    from.value = res.from
    to.value = res.to
  }
}
onMounted(() => void load())
function onFrom(v: string) {
  from.value = v
  if (v && to.value && v <= to.value) void load()
}
function onTo(v: string) {
  to.value = v
  if (v && from.value && from.value <= v) void load()
}
const rangeInvalid = computed(() => !!from.value && !!to.value && from.value > to.value)

const som = (n: number) => `${formatSom(n)} ${t('finance.money.unit')}`

const METHODS = ['cash', 'card_terminal', 'bank', 'click', 'payme', 'transfer'] as const
const usedMethods = computed(() =>
  METHODS.filter((m) => (data.value?.totals.byMethod?.[m] ?? 0) !== 0),
)

type Row = MonthlyRow & { id: string; isTotal?: boolean }
const rows = computed<Row[]>(() => {
  const d = data.value
  if (!d) return []
  const list: Row[] = d.months.map((m) => ({ ...m, id: m.period }))
  if (list.length) list.push({ ...d.totals, period: '', id: 'total', isTotal: true })
  return list
})

const kpis = computed<Kpi[]>(() => {
  const tot = data.value?.totals
  if (!tot) return []
  return [
    { key: 'charged', label: t('finance.reports.monthly.kpiCharged'), value: som(tot.charged) },
    {
      key: 'accrualNet',
      label: t('finance.reports.monthly.kpiAccrualNet'),
      value: som(tot.accrualNet),
    },
    {
      key: 'collected',
      label: t('finance.reports.monthly.kpiCollected'),
      value: som(tot.collected),
    },
    {
      key: 'netCollected',
      label: t('finance.reports.monthly.kpiNetCollected'),
      value: som(tot.netCollected),
      tone: 'success',
    },
  ]
})

const columns = computed<TableColumn[]>(() => [
  { key: 'period', label: t('finance.reports.monthly.colMonth') },
  { key: 'charged', label: t('finance.reports.monthly.colCharged'), align: 'right' },
  { key: 'discount', label: t('finance.reports.monthly.colDiscount'), align: 'right' },
  { key: 'adjustment', label: t('finance.reports.monthly.colAdjustment'), align: 'right' },
  { key: 'accrualNet', label: t('finance.reports.monthly.colAccrualNet'), align: 'right' },
  { key: 'collected', label: t('finance.reports.monthly.colCollected'), align: 'right' },
  ...usedMethods.value.map((m) => ({
    key: `m-${m}`,
    label: t(`finance.methods.${m}`),
    align: 'right' as const,
  })),
  { key: 'refunds', label: t('finance.reports.monthly.colRefunds'), align: 'right' },
  { key: 'netCollected', label: t('finance.reports.monthly.colNetCollected'), align: 'right' },
])

function monthLabel(period: string): string {
  const m = monthFull(period)
  const y = period.slice(0, 4)
  return m ? `${m.charAt(0).toUpperCase()}${m.slice(1)} ${y}` : period
}
const methodOf = (row: Row, key: string) =>
  row.byMethod?.[key.slice(2) as (typeof METHODS)[number]] ?? 0
</script>

<template>
  <section :aria-label="t('finance.reports.tabs.monthly')">
    <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div class="flex flex-wrap items-end gap-3">
        <div class="w-40">
          <BaseInput
            :model-value="from"
            type="month"
            :label="t('finance.reports.monthly.from')"
            data-testid="monthly-from"
            @update:model-value="onFrom"
          />
        </div>
        <div class="w-40">
          <BaseInput
            :model-value="to"
            type="month"
            :label="t('finance.reports.monthly.to')"
            data-testid="monthly-to"
            @update:model-value="onTo"
          />
        </div>
      </div>
      <ReportExcelButton
        url="/finance/reports/monthly"
        :params="{ from: from || undefined, to: to || undefined }"
        fallback-name="oylik-hisobot.xlsx"
        :disabled="!data || rangeInvalid"
      />
    </div>
    <p v-if="rangeInvalid" class="mb-3 text-sm text-danger" role="alert">
      {{ t('finance.reports.monthly.rangeInvalid') }}
    </p>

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
      <EmptyState v-if="data.months.length === 0" :title="t('finance.reports.monthly.empty')" />
      <div v-else class="rounded-xl border border-border bg-surface shadow-card">
        <BaseTable
          :columns="columns"
          :rows="rows"
          :loading="report.loading.value"
          :caption="t('finance.reports.tabs.monthly')"
        >
          <template #cell-period="{ row }">
            <span class="whitespace-nowrap" :class="row.isTotal ? 'font-semibold' : ''">
              {{ row.isTotal ? t('finance.reports.total') : monthLabel(row.period) }}
            </span>
          </template>
          <template
            v-for="k in ['charged', 'accrualNet', 'collected', 'refunds', 'netCollected']"
            :key="k"
            #[`cell-${k}`]="{ row }"
          >
            <span class="tabular-nums" :class="row.isTotal ? 'font-semibold' : ''">
              {{ formatSom(row[k as keyof MonthlyRow] as number) }}
            </span>
          </template>
          <template #cell-discount="{ row }">
            <span class="tabular-nums" :class="row.isTotal ? 'font-semibold' : ''">
              {{ row.discount > 0 ? `−${formatSom(row.discount)}` : '0' }}
            </span>
          </template>
          <template #cell-adjustment="{ row }">
            <span class="tabular-nums" :class="row.isTotal ? 'font-semibold' : ''">
              {{ formatSignedSom(row.adjustment) }}
            </span>
          </template>
          <template v-for="m in usedMethods" :key="m" #[`cell-m-${m}`]="{ row }">
            <span class="tabular-nums" :class="row.isTotal ? 'font-semibold' : 'text-fg-muted'">
              {{ formatSom(methodOf(row, `m-${m}`)) }}
            </span>
          </template>
        </BaseTable>
      </div>
      <p class="mt-3 text-xs text-fg-muted">{{ t('finance.reports.monthly.footnote') }}</p>
    </template>
  </section>
</template>
