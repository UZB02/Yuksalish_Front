<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  financeApi,
  type DiscountKind,
  type DiscountReportItem,
  type DiscountsReport,
} from '@/api/finance.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import BaseTable, { type TableColumn } from '@/components/ui/BaseTable.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useAcademicYearLookup } from '@/composables/useLookups'
import { useReportData } from '@/composables/useReportData'
import { monthShort } from '@/utils/financeFormat'
import { formatDayMonth } from '@/utils/format'
import { formatSom } from '@/utils/money'
import ReportExcelButton from './ReportExcelButton.vue'
import ReportKpis, { type Kpi } from './ReportKpis.vue'

const { t } = useI18n()
const years = useAcademicYearLookup()
const yearId = ref('')
const kind = ref('')
const status = ref('')
const params = computed(() => ({
  academicYearId: yearId.value || undefined,
  kind: (kind.value || undefined) as DiscountKind | undefined,
  status: (status.value || undefined) as 'active' | 'revoked' | undefined,
}))
const report = useReportData<DiscountsReport>(() => financeApi.discountsReport(params.value))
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
function onKind(v: string | null) {
  kind.value = v ?? ''
  void load()
}
function onStatus(v: string | null) {
  status.value = v ?? ''
  void load()
}

const KINDS: DiscountKind[] = ['sibling', 'staff_child', 'achievement', 'social', 'other']
const yearOptions = computed(() => years.items.value.map((y) => ({ value: y.id, label: y.name })))
const kindOptions = computed(() => [
  { value: '', label: t('finance.reports.discounts.allKinds') },
  ...KINDS.map((k) => ({ value: k, label: t(`finance.discountKinds.${k}`) })),
])
const statusOptions = computed(() => [
  { value: '', label: t('finance.reports.discounts.allStatuses') },
  { value: 'active', label: t('finance.discountStatus.active') },
  { value: 'revoked', label: t('finance.discountStatus.revoked') },
])
const som = (n: number) => `${formatSom(n)} ${t('finance.money.unit')}`

const kpis = computed<Kpi[]>(() => {
  const d = data.value
  if (!d) return []
  return [
    {
      key: 'count',
      label: t('finance.reports.discounts.kpiCount'),
      value: String(d.totals.count),
    },
    {
      key: 'amount',
      label: t('finance.reports.discounts.kpiAmount'),
      value: som(d.totals.givenAmount),
      tone: 'danger',
    },
  ]
})

type Row = DiscountReportItem
const items = computed<Row[]>(() => data.value?.items ?? [])
const hasShared = computed(() => items.value.some((i) => i.shared))
const columns = computed<TableColumn[]>(() => [
  { key: 'student', label: t('finance.reports.discounts.colStudent') },
  {
    key: 'contract',
    label: t('finance.reports.discounts.colContract'),
    class: 'hidden md:table-cell',
  },
  { key: 'percent', label: t('finance.reports.discounts.colPercent'), align: 'right' },
  { key: 'periods', label: t('finance.reports.discounts.colPeriods') },
  { key: 'kind', label: t('finance.reports.discounts.colKind') },
  { key: 'status', label: t('finance.reports.discounts.colStatus') },
  { key: 'amount', label: t('finance.reports.discounts.colAmount'), align: 'right' },
  { key: 'by', label: t('finance.reports.discounts.colApprovedBy'), class: 'hidden lg:table-cell' },
  {
    key: 'createdAt',
    label: t('finance.reports.discounts.colDate'),
    class: 'hidden lg:table-cell',
  },
])
function periodsText(p: string[]): string {
  if (p.length === 0) return '—'
  if (p.length === 1) return monthShort(p[0]!)
  return `${monthShort(p[0]!)} – ${monthShort(p[p.length - 1]!)} (${p.length})`
}
</script>

<template>
  <section :aria-label="t('finance.reports.tabs.discounts')">
    <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div class="flex flex-wrap items-end gap-3">
        <div class="w-44">
          <BaseSelect
            :model-value="yearId"
            :options="yearOptions"
            :label="t('finance.reports.year')"
            data-testid="discounts-year"
            @update:model-value="onYear"
          />
        </div>
        <div class="w-48">
          <BaseSelect
            :model-value="kind"
            :options="kindOptions"
            :label="t('finance.reports.discounts.kind')"
            data-testid="discounts-kind"
            @update:model-value="onKind"
          />
        </div>
        <div class="w-40">
          <BaseSelect
            :model-value="status"
            :options="statusOptions"
            :label="t('finance.reports.discounts.status')"
            data-testid="discounts-status"
            @update:model-value="onStatus"
          />
        </div>
      </div>
      <ReportExcelButton
        url="/finance/reports/discounts"
        :params="params"
        fallback-name="chegirmalar-hisoboti.xlsx"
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
      <ul
        v-if="data.byKind.length"
        class="mb-4 flex flex-wrap gap-2 text-sm"
        :aria-label="t('finance.reports.discounts.byKind')"
        data-testid="discounts-bykind"
      >
        <li
          v-for="k in data.byKind"
          :key="k.kind"
          class="rounded-lg border border-border bg-surface px-3 py-1.5"
        >
          <span class="text-fg-muted">{{ t(`finance.discountKinds.${k.kind}`) }}:</span>
          <b class="ml-1 tabular-nums text-fg">{{ som(k.givenAmount) }}</b>
          <span class="ml-1 text-xs text-fg-muted">({{ k.count }})</span>
        </li>
      </ul>
      <EmptyState v-if="items.length === 0" :title="t('finance.reports.discounts.empty')" />
      <div v-else class="rounded-xl border border-border bg-surface shadow-card">
        <BaseTable
          :columns="columns"
          :rows="items"
          :loading="report.loading.value"
          :caption="t('finance.reports.tabs.discounts')"
        >
          <template #cell-student="{ row }">
            <span class="font-medium">{{ row.studentName }}</span>
            <span v-if="row.className" class="ml-1 text-fg-muted">{{ row.className }}</span>
            <span v-if="row.shared" class="block text-xs text-fg-muted" data-testid="shared-note">
              {{ t('finance.reports.discounts.sharedNote') }}
            </span>
          </template>
          <template #cell-contract="{ row }">№ {{ row.contractNumber }}</template>
          <template #cell-percent="{ row }">
            <span class="tabular-nums">{{ row.percent }}%</span>
          </template>
          <template #cell-periods="{ row }">
            <span class="whitespace-nowrap">{{ periodsText(row.periods) }}</span>
          </template>
          <template #cell-kind="{ row }">{{ t(`finance.discountKinds.${row.kind}`) }}</template>
          <template #cell-status="{ row }">
            <BaseBadge :tone="row.status === 'active' ? 'success' : 'neutral'">
              {{ t(`finance.discountStatus.${row.status}`) }}
            </BaseBadge>
          </template>
          <template #cell-amount="{ row }">
            <b class="tabular-nums">{{ formatSom(row.givenAmount) }}</b>
          </template>
          <template #cell-by="{ row }">{{ row.approvedByName ?? '—' }}</template>
          <template #cell-createdAt="{ row }">{{ formatDayMonth(row.createdAt) }}</template>
        </BaseTable>
      </div>
      <p v-if="hasShared" class="mt-3 text-xs text-fg-muted">
        {{ t('finance.reports.discounts.sharedFootnote') }}
      </p>
    </template>
  </section>
</template>
