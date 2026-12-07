<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Pencil, Plus } from 'lucide-vue-next'
import { financeApi, type FeePlan } from '@/api/finance.api'
import FeePlanFormModal from '@/components/finance/FeePlanFormModal.vue'
import FinanceNotices from '@/components/finance/FinanceNotices.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import BaseTable, { type TableColumn } from '@/components/ui/BaseTable.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFinanceAccess } from '@/composables/useFinanceAccess'
import { useAcademicYearLookup } from '@/composables/useLookups'
import { useToast } from '@/composables/useToast'
import { financeErrorMessage } from '@/utils/financeErrors'
import { formatSom } from '@/utils/money'

const { t } = useI18n()
const toast = useToast()
const access = useFinanceAccess()
const years = useAcademicYearLookup()

const yearId = ref('')
const activeFilter = ref('')
const items = ref<FeePlan[]>([])
const loading = ref(false)
const error = ref('')
let seq = 0

const yearOptions = computed(() => [
  { value: '', label: t('finance.plans.allYears') },
  ...years.items.value.map((y) => ({ value: y.id, label: y.name })),
])
const activeOptions = computed(() => [
  { value: '', label: t('common.all') },
  { value: 'true', label: t('common.active') },
  { value: 'false', label: t('common.inactive') },
])
const yearFormOptions = computed(() => yearOptions.value.filter((o) => o.value !== ''))

const columns = computed<TableColumn[]>(() => [
  { key: 'name', label: t('finance.plans.name') },
  { key: 'classes', label: t('finance.plans.classes'), class: 'hidden md:table-cell' },
  { key: 'grades', label: t('finance.plans.grades'), class: 'hidden lg:table-cell' },
  { key: 'monthlyAmount', label: t('finance.plans.monthly'), align: 'right' },
  { key: 'dueDay', label: t('finance.plans.dueDay'), class: 'hidden sm:table-cell' },
  { key: 'isActive', label: t('common.status') },
  ...(access.canManage.value
    ? [{ key: 'actions', label: t('common.actions'), align: 'right' as const }]
    : []),
])

async function load() {
  if (access.needsSchool.value) return
  const my = ++seq
  loading.value = true
  error.value = ''
  try {
    const res = await financeApi.feePlans({
      academicYearId: yearId.value || undefined,
      isActive: activeFilter.value === '' ? undefined : activeFilter.value === 'true',
    })
    if (my === seq) items.value = res.items
  } catch (e) {
    if (my === seq) {
      items.value = []
      error.value = financeErrorMessage(e, t)
    }
  } finally {
    if (my === seq) loading.value = false
  }
}

onMounted(async () => {
  if (!access.needsSchool.value) await years.load()
  // Standart: faol o'quv yili
  if (years.activeYear.value) yearId.value = years.activeYear.value.id
  else void load()
})
watch([yearId, activeFilter], () => void load())
watch(
  () => access.needsSchool.value,
  async () => {
    await years.load()
    void load()
  },
)

const formOpen = ref(false)
const editing = ref<FeePlan | null>(null)
function openCreate() {
  editing.value = null
  formOpen.value = true
}
function openEdit(p: FeePlan) {
  editing.value = p
  formOpen.value = true
}
async function afterSave() {
  toast.success(t('finance.plans.saved'))
  await load()
}
const defaultYear = computed(() => yearId.value || years.activeYear.value?.id || '')
const gradesText = (p: FeePlan) =>
  p.gradeLevels.length ? [...p.gradeLevels].sort((a, b) => a - b).join(', ') : '—'
const classesText = (p: FeePlan) =>
  p.classes.length ? p.classes.map((c) => c.name).join(', ') : '—'
</script>

<template>
  <div>
    <PageHeader :title="t('finance.plans.title')" :description="t('finance.plans.description')">
      <template #actions>
        <BaseButton
          v-if="access.canManageRaw.value"
          :disabled="!access.canManage.value"
          data-testid="plan-create"
          @click="openCreate"
        >
          <Plus class="h-4 w-4" aria-hidden="true" />
          {{ t('finance.plans.create') }}
        </BaseButton>
      </template>
    </PageHeader>

    <FinanceNotices />

    <template v-if="!access.needsSchool.value">
      <div class="mb-4 grid gap-3 sm:grid-cols-2 lg:max-w-xl">
        <BaseSelect
          v-model="yearId"
          :label="t('finance.plans.year')"
          :options="yearOptions"
          data-testid="plan-year-filter"
        />
        <BaseSelect
          v-model="activeFilter"
          :label="t('common.status')"
          :options="activeOptions"
          data-testid="plan-active-filter"
        />
      </div>

      <EmptyState v-if="error" :title="t('finance.plans.loadFailed')" :description="error" />
      <EmptyState
        v-else-if="!loading && items.length === 0"
        :title="t('finance.plans.empty')"
        :description="t('finance.plans.emptyHint')"
      />
      <div v-else class="rounded-xl border border-border bg-surface shadow-card">
        <BaseTable
          :columns="columns"
          :rows="items"
          :loading="loading"
          :caption="t('finance.plans.title')"
        >
          <template #cell-name="{ row }">
            <span class="font-medium text-fg">{{ row.name }}</span>
          </template>
          <template #cell-classes="{ row }">{{ classesText(row) }}</template>
          <template #cell-grades="{ row }">{{ gradesText(row) }}</template>
          <template #cell-monthlyAmount="{ row }">
            <span class="font-medium tabular-nums text-fg">{{ formatSom(row.monthlyAmount) }}</span>
          </template>
          <template #cell-dueDay="{ row }">{{ row.dueDay ?? '—' }}</template>
          <template #cell-isActive="{ row }">
            <BaseBadge :tone="row.isActive ? 'success' : 'neutral'">
              {{ row.isActive ? t('common.active') : t('common.inactive') }}
            </BaseBadge>
          </template>
          <template #cell-actions="{ row }">
            <BaseButton
              size="sm"
              variant="ghost"
              :disabled="!access.canManage.value"
              :aria-label="t('finance.plans.editAria', { name: row.name })"
              data-testid="plan-edit"
              @click="openEdit(row)"
            >
              <Pencil class="h-4 w-4" aria-hidden="true" />
            </BaseButton>
          </template>
        </BaseTable>
      </div>
    </template>

    <FeePlanFormModal
      :open="formOpen"
      :plan="editing"
      :years="yearFormOptions"
      :default-year-id="defaultYear"
      @close="formOpen = false"
      @done="afterSave"
    />
  </div>
</template>
