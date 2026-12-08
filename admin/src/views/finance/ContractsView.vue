<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { FileUp, Layers, Pencil, Plus, Search } from 'lucide-vue-next'
import {
  financeApi,
  type BulkAmendResult,
  type BulkCreateResult,
  type OpeningImportResult,
  type ContractCreateResult,
  type ContractListItem,
  type ContractStatus,
  type FinanceClass,
} from '@/api/finance.api'
import BulkAmendModal from '@/components/finance/BulkAmendModal.vue'
import BulkContractsModal from '@/components/finance/BulkContractsModal.vue'
import ContractCreateModal from '@/components/finance/ContractCreateModal.vue'
import FinanceNotices from '@/components/finance/FinanceNotices.vue'
import OpeningImportModal from '@/components/finance/OpeningImportModal.vue'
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
import { useAcademicYearLookup } from '@/composables/useLookups'
import { usePagination } from '@/composables/usePagination'
import { useToast } from '@/composables/useToast'
import { statusTone } from '@/utils/contractStatus'
import { financeErrorMessage } from '@/utils/financeErrors'
import { formatSom } from '@/utils/money'

const { t } = useI18n()
const router = useRouter()
const toast = useToast()
const access = useFinanceAccess()
const years = useAcademicYearLookup()

const q = ref('')
const debouncedQ = useDebounce(q, 350)
const status = ref('')
const classId = ref('')
const recalcOnly = ref(false)

const classes = ref<FinanceClass[]>([])
const classesFailed = ref(false)

const list = usePagination<ContractListItem>(
  ({ page, limit }) =>
    financeApi.contractList({
      q: debouncedQ.value.trim() || undefined,
      status: (status.value || undefined) as ContractStatus | undefined,
      classId: classId.value || undefined,
      recalcPending: recalcOnly.value ? true : undefined,
      page,
      limit,
    }),
  { limit: 20 },
)

const STATUSES: ContractStatus[] = ['draft', 'active', 'terminated', 'cancelled']
const statusOptions = computed(() => [
  { value: '', label: t('common.all') },
  ...STATUSES.map((s) => ({ value: s, label: t(`finance.contractStatus.${s}`) })),
])
const classOptions = computed(() => [
  { value: '', label: t('common.all') },
  ...classes.value.map((c) => ({ value: c.id, label: c.name })),
])

const columns = computed<TableColumn[]>(() => [
  { key: 'number', label: t('finance.contracts.colNumber') },
  { key: 'student', label: t('finance.contracts.colStudent') },
  { key: 'plan', label: t('finance.contracts.colPlan'), class: 'hidden lg:table-cell' },
  { key: 'monthlyAmount', label: t('finance.contracts.colMonthly'), align: 'right' },
  { key: 'discount', label: t('finance.contracts.colDiscount'), class: 'hidden md:table-cell' },
  { key: 'period', label: t('finance.contracts.colPeriod'), class: 'hidden xl:table-cell' },
  { key: 'status', label: t('finance.student.colStatus') },
])

async function loadClasses() {
  try {
    classes.value = await financeApi.classes()
    classesFailed.value = false
  } catch {
    classes.value = []
    classesFailed.value = true // sinf ruxsati yo'q: filtr yashiriladi
  }
}

onMounted(() => {
  if (access.needsSchool.value) return
  void list.load()
  void loadClasses()
  void years.load()
})
watch([debouncedQ, status, classId, recalcOnly], () => {
  if (!access.needsSchool.value) void list.reset()
})
watch(
  () => access.needsSchool.value,
  (n) => {
    if (n) return
    void list.load()
    void loadClasses()
    void years.load()
  },
)

const errorText = computed(() => (list.error.value ? financeErrorMessage(list.error.value, t) : ''))
const filtered = computed(
  () => !!(debouncedQ.value.trim() || status.value || classId.value || recalcOnly.value),
)

const createOpen = ref(false)
const yearOptions = computed(() => years.items.value.map((y) => ({ value: y.id, label: y.name })))
const canCreate = computed(() => access.canManageRaw.value && access.canView.value)

function afterCreate(c: ContractCreateResult) {
  toast.success(t('finance.contracts.created'))
  void router.push({ name: 'finance-contract', params: { id: c.id } })
}

const bulkOpen = ref(false)
const bulkAmendOpen = ref(false)
const openingImportOpen = ref(false)
function afterOpeningImport(r: OpeningImportResult) {
  toast.success(t('finance.openingImport.toast', { n: r.result.counts.created }))
}
function afterBulkCreate(r: BulkCreateResult) {
  toast.success(t('finance.bulkCreate.toast', { n: r.result.counts.created }))
  void list.reset()
}
function afterBulkAmend(r: BulkAmendResult) {
  toast.success(t('finance.bulkAmend.toast', { n: r.result.counts.amendments }))
  void list.reset()
}
const period = (c: ContractListItem) => `${c.startPeriod} → ${c.endPeriod ?? '…'}`
</script>

<template>
  <div>
    <PageHeader
      :title="t('finance.contracts.title')"
      :description="t('finance.contracts.description')"
    >
      <template #actions>
        <BaseButton
          v-if="canCreate"
          variant="secondary"
          :disabled="!access.canManage.value"
          data-testid="contract-bulk-amend"
          @click="bulkAmendOpen = true"
        >
          <Pencil class="h-4 w-4" aria-hidden="true" />
          {{ t('finance.bulkAmend.open') }}
        </BaseButton>
        <BaseButton
          v-if="access.canApprove.value"
          variant="secondary"
          :disabled="access.writeBlocked.value"
          data-testid="opening-import-open"
          @click="openingImportOpen = true"
        >
          <FileUp class="h-4 w-4" aria-hidden="true" />
          {{ t('finance.openingImport.open') }}
        </BaseButton>
        <BaseButton
          v-if="canCreate"
          variant="secondary"
          :disabled="!access.canManage.value"
          data-testid="contract-bulk-create"
          @click="bulkOpen = true"
        >
          <Layers class="h-4 w-4" aria-hidden="true" />
          {{ t('finance.bulkCreate.open') }}
        </BaseButton>
        <BaseButton
          v-if="canCreate"
          :disabled="!access.canManage.value"
          data-testid="contract-create"
          @click="createOpen = true"
        >
          <Plus class="h-4 w-4" aria-hidden="true" />
          {{ t('finance.contracts.create') }}
        </BaseButton>
      </template>
    </PageHeader>

    <FinanceNotices />

    <template v-if="!access.needsSchool.value">
      <div class="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
        <div>
          <label for="contracts-q" class="mb-1.5 block text-sm font-medium text-fg">
            {{ t('common.search') }}
          </label>
          <div class="relative">
            <Search
              class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
              aria-hidden="true"
            />
            <input
              id="contracts-q"
              v-model="q"
              type="search"
              autocomplete="off"
              :placeholder="t('finance.contracts.searchPlaceholder')"
              class="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm text-fg outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/30"
              data-testid="contracts-search"
            />
          </div>
        </div>
        <BaseSelect
          v-model="status"
          :label="t('common.status')"
          :options="statusOptions"
          data-testid="contracts-status"
        />
        <BaseSelect
          v-if="!classesFailed"
          v-model="classId"
          :label="t('finance.contracts.class')"
          :options="classOptions"
          data-testid="contracts-class"
        />
        <BaseCheckbox
          v-model="recalcOnly"
          :label="t('finance.recalc.pendingFilter')"
          class="pb-2"
          data-testid="contracts-recalc"
        />
      </div>

      <EmptyState
        v-if="errorText"
        :title="t('finance.contracts.loadFailed')"
        :description="errorText"
      />
      <EmptyState
        v-else-if="!list.loading.value && list.items.value.length === 0"
        :title="filtered ? t('common.noResults') : t('finance.contracts.empty')"
        :description="filtered ? undefined : t('finance.contracts.emptyHint')"
      />
      <div v-else class="rounded-xl border border-border bg-surface shadow-card">
        <BaseTable
          :columns="columns"
          :rows="list.items.value"
          :loading="list.loading.value"
          :caption="t('finance.contracts.title')"
        >
          <template #cell-number="{ row }">
            <RouterLink
              :to="{ name: 'finance-contract', params: { id: row.id } }"
              class="font-medium text-primary-700 hover:underline"
              data-testid="contract-link"
            >
              {{ row.number }}
            </RouterLink>
          </template>
          <template #cell-student="{ row }">
            <p class="font-medium text-fg">{{ row.student.fullName }}</p>
            <p class="text-xs text-fg-muted">{{ row.student.className ?? '—' }}</p>
          </template>
          <template #cell-plan="{ row }">{{ row.feePlanName ?? '—' }}</template>
          <template #cell-monthlyAmount="{ row }">
            <span class="font-medium tabular-nums text-fg">{{ formatSom(row.monthlyAmount) }}</span>
          </template>
          <template #cell-discount="{ row }">
            <BaseBadge v-if="row.currentDiscountPercent > 0" tone="primary">
              −{{ row.currentDiscountPercent }}%
            </BaseBadge>
            <span v-else class="text-fg-muted">—</span>
          </template>
          <template #cell-period="{ row }">
            <span class="whitespace-nowrap text-fg-muted">{{ period(row) }}</span>
          </template>
          <template #cell-status="{ row }">
            <div class="flex flex-wrap items-center gap-1.5">
              <BaseBadge :tone="statusTone(row.status)">
                {{ t(`finance.contractStatus.${row.status}`) }}
              </BaseBadge>
              <BaseBadge v-if="row.recalcPendingAt" tone="warning" data-testid="pending-badge">
                {{ t('finance.recalc.pendingBadge') }}
              </BaseBadge>
            </div>
          </template>
        </BaseTable>
        <BasePagination
          :page="list.page.value"
          :total-pages="list.totalPages.value"
          :total="list.total.value"
          :limit="list.limit.value"
          @change="list.setPage"
        />
      </div>
    </template>

    <ContractCreateModal
      :open="createOpen"
      :years="yearOptions"
      :default-year-id="years.activeYear.value?.id ?? ''"
      @close="createOpen = false"
      @done="afterCreate"
    />
    <BulkContractsModal
      :open="bulkOpen"
      :years="yearOptions"
      :default-year-id="years.activeYear.value?.id ?? ''"
      @close="bulkOpen = false"
      @done="afterBulkCreate"
    />
    <OpeningImportModal
      :open="openingImportOpen"
      @close="openingImportOpen = false"
      @done="afterOpeningImport"
    />
    <BulkAmendModal
      :open="bulkAmendOpen"
      :years="yearOptions"
      :default-year-id="years.activeYear.value?.id ?? ''"
      @close="bulkAmendOpen = false"
      @done="afterBulkAmend"
    />
  </div>
</template>
