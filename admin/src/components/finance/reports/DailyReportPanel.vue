<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { financeApi, type DailyReport } from '@/api/finance.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseTable, { type TableColumn } from '@/components/ui/BaseTable.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useReportData } from '@/composables/useReportData'
import { formatTimeTashkent } from '@/utils/financeFormat'
import { formatSom } from '@/utils/money'
import { todayTashkent } from '@/utils/scoring'
import ReportExcelButton from './ReportExcelButton.vue'
import ReportKpis, { type Kpi } from './ReportKpis.vue'

const { t } = useI18n()
/** `?date=YYYY-MM-DD` (masalan, Barcha maktablar ogohlantirishidan) bo'lsa o'sha kun ochiladi */
const queryDate = useRoute()?.query.date
const date = ref(
  typeof queryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(queryDate)
    ? queryDate
    : todayTashkent(),
)
const report = useReportData<DailyReport>(() => financeApi.dailyReport({ date: date.value }))
const data = report.data

onMounted(() => void report.load())
watch(date, (d) => {
  if (d) void report.load()
})

const som = (n: number) => `${formatSom(n)} ${t('finance.money.unit')}`

const kpis = computed<Kpi[]>(() => {
  const tot = data.value?.total
  if (!tot) return []
  return [
    {
      key: 'payments',
      label: t('finance.reports.daily.kpiPayments'),
      value: som(tot.payments.sum),
      sub: t('finance.reports.daily.count', { n: tot.payments.count }),
    },
    {
      key: 'refunds',
      label: t('finance.reports.daily.kpiRefunds'),
      value: som(tot.refunds.sum),
      sub: t('finance.reports.daily.count', { n: tot.refunds.count }),
    },
    {
      key: 'reversals',
      label: t('finance.reports.daily.kpiReversals'),
      value: som(tot.reversals.sum),
      sub: t('finance.reports.daily.count', { n: tot.reversals.count }),
    },
    {
      key: 'net',
      label: t('finance.reports.daily.kpiNet'),
      value: som(tot.net),
      tone: tot.net < 0 ? 'danger' : 'success',
    },
  ]
})

interface CashierRow {
  id: string
  cashier: string
  method: string
  payments: number
  refunds: number
  net: number
  total: boolean
}
const cashierRows = computed<CashierRow[]>(() => {
  const out: CashierRow[] = []
  for (const c of data.value?.cashiers ?? []) {
    const name = c.cashierName ?? '—'
    for (const m of c.methods) {
      out.push({
        id: `${c.cashierId}-${m.method}`,
        cashier: name,
        method: t(`finance.methods.${m.method}`),
        payments: m.payments.sum,
        refunds: m.refunds.sum,
        net: m.net,
        total: false,
      })
    }
    out.push({
      id: `${c.cashierId}-total`,
      cashier: name,
      method: t('finance.reports.total'),
      payments: c.total.payments.sum,
      refunds: c.total.refunds.sum,
      net: c.total.net,
      total: true,
    })
  }
  return out
})
const cashierCols = computed<TableColumn[]>(() => [
  { key: 'cashier', label: t('finance.reports.daily.colCashier') },
  { key: 'method', label: t('finance.reports.daily.colMethod') },
  { key: 'payments', label: t('finance.reports.daily.colPayments'), align: 'right' },
  { key: 'refunds', label: t('finance.reports.daily.colRefunds'), align: 'right' },
  { key: 'net', label: t('finance.reports.daily.colNet'), align: 'right' },
])

const payments = computed(() => data.value?.payments ?? [])
const payCols = computed<TableColumn[]>(() => [
  { key: 'time', label: t('finance.reports.daily.colTime') },
  { key: 'receiptNo', label: t('finance.reports.daily.colReceipt') },
  { key: 'student', label: t('finance.reports.daily.colStudent') },
  { key: 'method', label: t('finance.reports.daily.colMethod') },
  { key: 'amount', label: t('finance.reports.daily.colAmount'), align: 'right' },
  { key: 'cashier', label: t('finance.reports.daily.colCashier') },
])
const empty = computed(
  () => !!data.value && data.value.cashiers.length === 0 && payments.value.length === 0,
)
</script>

<template>
  <section :aria-label="t('finance.reports.tabs.daily')">
    <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div class="w-44">
        <BaseInput
          v-model="date"
          type="date"
          :label="t('finance.reports.daily.date')"
          data-testid="daily-date"
        />
      </div>
      <ReportExcelButton
        url="/finance/reports/daily"
        :params="{ date }"
        fallback-name="kunlik-kassa.xlsx"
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
      <EmptyState v-if="empty" :title="t('finance.reports.daily.empty')" />
      <template v-else>
        <div class="mb-4 rounded-xl border border-border bg-surface shadow-card">
          <BaseTable
            :columns="cashierCols"
            :rows="cashierRows"
            :loading="report.loading.value"
            :caption="t('finance.reports.daily.byCashier')"
          >
            <template #cell-payments="{ row }">
              <span class="tabular-nums" :class="row.total ? 'font-semibold' : ''">
                {{ formatSom(row.payments) }}
              </span>
            </template>
            <template #cell-refunds="{ row }">
              <span class="tabular-nums" :class="row.total ? 'font-semibold' : ''">
                {{ formatSom(row.refunds) }}
              </span>
            </template>
            <template #cell-net="{ row }">
              <span class="tabular-nums" :class="row.total ? 'font-semibold' : ''">
                {{ formatSom(row.net) }}
              </span>
            </template>
            <template #cell-method="{ row }">
              <span :class="row.total ? 'font-semibold' : 'text-fg-muted'">{{ row.method }}</span>
            </template>
          </BaseTable>
        </div>

        <div class="rounded-xl border border-border bg-surface shadow-card">
          <h3 class="px-4 pt-4 text-sm font-semibold text-fg">
            {{ t('finance.reports.daily.paymentsList') }}
          </h3>
          <BaseTable
            :columns="payCols"
            :rows="payments"
            :loading="report.loading.value"
            :caption="t('finance.reports.daily.paymentsList')"
          >
            <template #cell-time="{ row }">
              <span class="tabular-nums">{{ formatTimeTashkent(row.time) }}</span>
            </template>
            <template #cell-receiptNo="{ row }">{{ row.receiptNo ?? '—' }}</template>
            <template #cell-student="{ row }">{{ row.studentName ?? '—' }}</template>
            <template #cell-method="{ row }">
              <span class="whitespace-nowrap">
                {{ row.method ? t(`finance.methods.${row.method}`) : '—' }}
                <BaseBadge v-if="row.type === 'refund'" tone="warning">
                  {{ t('finance.types.refund') }}
                </BaseBadge>
                <BaseBadge v-if="row.reversed" tone="neutral">
                  {{ t('finance.types.reversal') }}
                </BaseBadge>
              </span>
            </template>
            <template #cell-amount="{ row }">
              <b class="tabular-nums" :class="row.type === 'refund' ? 'text-danger' : ''">
                {{ row.type === 'refund' ? '−' : '' }}{{ formatSom(row.amount) }}
              </b>
            </template>
            <template #cell-cashier="{ row }">{{ row.createdByName ?? '—' }}</template>
          </BaseTable>
          <p v-if="data.paymentsTruncated" class="px-4 pb-3 text-xs text-fg-muted">
            {{ t('finance.reports.daily.truncated') }}
          </p>
        </div>
      </template>
    </template>
  </section>
</template>
