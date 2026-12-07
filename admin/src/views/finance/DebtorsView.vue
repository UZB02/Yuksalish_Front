<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Search } from 'lucide-vue-next'
import { financeApi, type DebtorItem, type DebtorsTotals } from '@/api/finance.api'
import FinanceNotices from '@/components/finance/FinanceNotices.vue'
import ReportExcelButton from '@/components/finance/reports/ReportExcelButton.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import BaseTable, { type TableColumn } from '@/components/ui/BaseTable.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useDebounce } from '@/composables/useDebounce'
import { useFinanceAccess } from '@/composables/useFinanceAccess'
import { usePagination } from '@/composables/usePagination'
import { debtorStatus } from '@/utils/debtors'
import { financeErrorMessage } from '@/utils/financeErrors'
import { formatSom } from '@/utils/money'
import { todayTashkent } from '@/utils/scoring'

type Row = DebtorItem & { id: string }

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const access = useFinanceAccess()

// Filtr holati URL query'da: q, classId, status=overdue, inactive=1, page
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const q = ref(str(route.query.q))
const debouncedQ = useDebounce(q, 350)
const classId = ref(str(route.query.classId))
const status = ref<'all' | 'overdue'>(route.query.status === 'overdue' ? 'overdue' : 'all')
const includeInactive = ref(route.query.inactive === '1')

// Sinf filtri: debtors javobidagi sinflar (finance.view da sinflar ruxsati bo'lmasligi mumkin)
const classes = ref<{ id: string; name: string }[]>([])
const totals = ref<DebtorsTotals>({ count: 0, sum: 0, overdueSum: 0 })

const list = usePagination<Row>(
  async ({ page, limit }) => {
    const res = await financeApi.debtors({
      q: debouncedQ.value.trim() || undefined,
      classId: classId.value || undefined,
      status: status.value,
      includeInactive: includeInactive.value ? true : undefined,
      page,
      limit,
    })
    totals.value = res.totals
    if (res.classes) classes.value = res.classes
    return { items: res.items.map((d) => ({ ...d, id: d.studentId })), meta: res.meta }
  },
  { limit: 20 },
)
const initialPage = Number(route.query.page)
if (Number.isInteger(initialPage) && initialPage > 1) list.page.value = initialPage

function syncUrl() {
  const query: Record<string, string> = {}
  if (debouncedQ.value.trim()) query.q = debouncedQ.value.trim()
  if (classId.value) query.classId = classId.value
  if (status.value === 'overdue') query.status = 'overdue'
  if (includeInactive.value) query.inactive = '1'
  if (list.page.value > 1) query.page = String(list.page.value)
  void router.replace({ query })
}

function start() {
  void list.load()
}
onMounted(() => {
  if (!access.needsSchool.value) start()
})
watch(
  () => access.needsSchool.value,
  (n) => {
    if (!n) start()
  },
)
watch([debouncedQ, classId, status, includeInactive], () => {
  if (access.needsSchool.value) return
  void list.reset().then(syncUrl)
})
async function setPage(p: number) {
  await list.setPage(p)
  syncUrl()
}

const classOptions = computed(() => [
  { value: '', label: t('finance.debtors.allClasses') },
  ...classes.value.map((c) => ({ value: c.id, label: c.name })),
])
const errorText = computed(() => (list.error.value ? financeErrorMessage(list.error.value, t) : ''))
const notDue = computed(() => Math.max(0, totals.value.sum - totals.value.overdueSum))
const today = computed(() => todayTashkent())
/** Excel joriy filtrlarni yuboradi (sahifalashsiz) */
const exportParams = computed(() => ({
  q: debouncedQ.value.trim() || undefined,
  classId: classId.value || undefined,
  status: status.value,
  includeInactive: includeInactive.value ? true : undefined,
}))

const columns = computed<TableColumn[]>(() => [
  { key: 'student', label: t('finance.debtors.colStudent') },
  { key: 'class', label: t('finance.debtors.colClass') },
  { key: 'payer', label: t('finance.debtors.colPayer'), class: 'hidden md:table-cell' },
  { key: 'state', label: t('finance.debtors.colStatus') },
  {
    key: 'overdue',
    label: t('finance.debtors.colOverdue'),
    align: 'right',
    class: 'hidden sm:table-cell',
  },
  { key: 'balance', label: t('finance.debtors.colDebt'), align: 'right' },
])

function statusView(d: Row): { tone: 'neutral' | 'danger' | 'warning'; text: string } {
  const s = debtorStatus(d, today.value)
  if (s.kind === 'inactive') return { tone: 'neutral', text: t('finance.debtors.statusInactive') }
  if (s.kind === 'overdue') {
    return {
      tone: 'danger',
      text: s.month
        ? t('finance.debtors.statusOverdueFrom', { month: s.month })
        : t('finance.debtors.statusOverduePlain'),
    }
  }
  return {
    tone: 'warning',
    text:
      s.dueDay !== null
        ? t('finance.debtors.statusCurrent', { day: s.dueDay, month: s.month })
        : t('finance.debtors.statusNotDue'),
  }
}
</script>

<template>
  <div>
    <PageHeader
      :title="
        access.needsSchool.value
          ? t('finance.debtors.title')
          : t('finance.debtors.titleCount', { n: totals.count })
      "
      :description="`${t('finance.debtors.metaBalance')}. ${t('finance.debtors.metaOverdue')}`"
    >
      <template #actions>
        <ReportExcelButton
          v-if="access.canReports.value && !access.needsSchool.value"
          url="/finance/debtors/export"
          :params="exportParams"
          :with-format="false"
          fallback-name="qarzdorlar.xlsx"
          data-testid="debtors-excel"
        />
        <BaseButton variant="secondary" disabled :title="t('finance.debtors.remindHint')">
          {{ t('finance.debtors.remind') }}
        </BaseButton>
      </template>
    </PageHeader>

    <FinanceNotices />

    <template v-if="!access.needsSchool.value">
      <div class="mb-4 flex flex-wrap items-end gap-3">
        <div class="w-full sm:w-60">
          <label for="debtors-q" class="mb-1.5 block text-sm font-medium text-fg">
            {{ t('finance.debtors.searchLabel') }}
          </label>
          <div class="relative">
            <Search
              class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
              aria-hidden="true"
            />
            <input
              id="debtors-q"
              v-model="q"
              type="search"
              autocomplete="off"
              :placeholder="t('finance.debtors.searchPlaceholder')"
              class="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm text-fg outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/30"
              data-testid="debtors-search"
            />
          </div>
        </div>
        <div v-if="classes.length" class="w-full sm:w-48">
          <BaseSelect
            v-model="classId"
            :label="t('finance.debtors.classLabel')"
            :options="classOptions"
            data-testid="debtors-class"
          />
        </div>
        <div
          class="inline-flex overflow-hidden rounded-lg border border-border bg-surface"
          role="group"
          :aria-label="t('finance.debtors.statusFilter')"
        >
          <button
            v-for="s in ['all', 'overdue'] as const"
            :key="s"
            type="button"
            class="min-h-10 px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
            :class="
              status === s
                ? 'bg-primary-100 font-semibold text-primary-700'
                : 'text-fg hover:bg-surface-muted'
            "
            :aria-pressed="status === s"
            :data-testid="`debtors-status-${s}`"
            @click="status = s"
          >
            {{ s === 'all' ? t('finance.debtors.statusAll') : t('finance.debtors.statusOverdue') }}
          </button>
        </div>
        <BaseCheckbox
          v-model="includeInactive"
          :label="t('finance.debtors.includeInactive')"
          class="pb-2"
          data-testid="debtors-inactive"
        />
      </div>

      <p
        class="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-fg-muted"
        data-testid="debtors-sum"
      >
        <span>
          {{ t('finance.debtors.sumTotal') }}
          <b class="tabular-nums text-danger">{{ formatSom(totals.sum) }}</b>
        </span>
        <span>
          {{ t('finance.debtors.sumOverdue') }}
          <b class="tabular-nums text-fg">{{ formatSom(totals.overdueSum) }}</b>
        </span>
        <span>
          {{ t('finance.debtors.sumNotDue') }}
          <b class="tabular-nums text-fg">{{ formatSom(notDue) }}</b>
        </span>
      </p>

      <EmptyState
        v-if="errorText"
        :title="t('finance.debtors.loadFailed')"
        :description="errorText"
      />
      <EmptyState
        v-else-if="!list.loading.value && list.items.value.length === 0"
        :title="t('finance.debtors.empty')"
      />
      <div v-else class="rounded-xl border border-border bg-surface shadow-card">
        <BaseTable
          :columns="columns"
          :rows="list.items.value"
          :loading="list.loading.value"
          :caption="t('finance.debtors.title')"
        >
          <template #cell-student="{ row }">
            <RouterLink
              :to="{ name: 'finance-student', params: { id: row.studentId } }"
              class="font-medium text-primary-700 hover:underline"
              data-testid="debtor-link"
            >
              {{ row.fullName }}
            </RouterLink>
          </template>
          <template #cell-class="{ row }">
            <span class="whitespace-nowrap">{{ row.className }}</span>
          </template>
          <template #cell-payer="{ row }">
            <span :class="row.payerName ? 'text-fg' : 'text-fg-muted'">
              {{ row.payerName ?? '—' }}
            </span>
          </template>
          <template #cell-state="{ row }">
            <BaseBadge :tone="statusView(row).tone" data-testid="debtor-status">
              {{ statusView(row).text }}
            </BaseBadge>
          </template>
          <template #cell-overdue="{ row }">
            <span class="tabular-nums" :class="row.overdue > 0 ? 'text-danger' : 'text-fg-muted'">
              {{ row.overdue > 0 ? formatSom(row.overdue) : '—' }}
            </span>
          </template>
          <template #cell-balance="{ row }">
            <b class="tabular-nums text-fg">{{ formatSom(row.balance) }}</b>
          </template>
        </BaseTable>
        <BasePagination
          :page="list.page.value"
          :total-pages="list.totalPages.value"
          :total="list.total.value"
          :limit="list.limit.value"
          @change="setPage"
        />
      </div>
      <p v-if="!errorText" class="mt-3 text-xs text-fg-muted">
        {{ t('finance.debtors.footnote') }}
      </p>
    </template>
  </div>
</template>
