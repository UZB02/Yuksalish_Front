<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Ban, CheckCircle2, HeartHandshake, Phone, Trash2 } from 'lucide-vue-next'
import { toApiError, type ApiError } from '@/api/errors'
import { parentsApi } from '@/api/parents.api'
import type { ParentLinkRow, ParentLinkSource, ParentLinkStatus } from '@/api/types'
import ParentsImportWizard from '@/components/parents/ParentsImportWizard.vue'
import FromPhoneWizard from '@/components/parents/FromPhoneWizard.vue'
import ParentPhoneChangeModal from '@/components/parents/ParentPhoneChangeModal.vue'
import ParentPhoneVerifiedBadge from '@/components/parents/ParentPhoneVerifiedBadge.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import BaseTable, { type TableColumn } from '@/components/ui/BaseTable.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useClassLookup } from '@/composables/useLookups'
import { useParentLinkActions } from '@/composables/useParentLinkActions'
import { useAuthStore } from '@/stores/auth'
import type { ParentLinkParent } from '@/api/types'
import { errorMessage } from '@/utils/errors'
import { formatDateTimeTashkent } from '@/utils/format'
import { formatPhone, PARENT_SOURCES, PARENT_STATUSES, statusTone } from '@/utils/parents'

const wizardOpen = defineModel<boolean>('wizardOpen', { default: false })
const importOpen = defineModel<boolean>('importOpen', { default: false })

const { t } = useI18n()
const classes = useClassLookup()
const auth = useAuthStore()
// Telefonni faqat superadmin o'zgartiradi (Parent global hisob)
const phoneTarget = ref<ParentLinkParent | null>(null)
const phoneOpen = ref(false)
function openPhone(p: ParentLinkParent) {
  phoneTarget.value = p
  phoneOpen.value = true
}

const LIMIT = 20
const filters = reactive({ status: '', source: '', classId: '' })
const page = ref(1)
const rows = ref<ParentLinkRow[]>([])
const total = ref(0)
const totalPages = ref(1)
const loading = ref(true)
const error = ref<ApiError | null>(null)
let seq = 0

async function load() {
  const current = ++seq
  loading.value = true
  error.value = null
  try {
    const res = await parentsApi.list({
      page: page.value,
      limit: LIMIT,
      status: (filters.status || undefined) as ParentLinkStatus | undefined,
      source: (filters.source || undefined) as ParentLinkSource | undefined,
      classId: filters.classId || undefined,
    })
    if (current !== seq) return
    rows.value = res.items
    total.value = res.meta.total
    totalPages.value = Math.max(1, res.meta.totalPages)
  } catch (e) {
    if (current !== seq) return
    rows.value = []
    error.value = toApiError(e)
  } finally {
    if (current === seq) loading.value = false
  }
}

watch(
  () => [filters.status, filters.source, filters.classId],
  () => {
    if (page.value !== 1) page.value = 1
    else void load()
  },
)
watch(page, () => load())
onMounted(() => {
  void load()
  void classes.load()
})

const hasFilters = computed(() => !!(filters.status || filters.source || filters.classId))
function resetFilters() {
  filters.status = ''
  filters.source = ''
  filters.classId = ''
}

const statusOptions = computed(() =>
  PARENT_STATUSES.map((s) => ({ value: s, label: t(`parents.statuses.${s}`) })),
)
const sourceOptions = computed(() =>
  PARENT_SOURCES.map((s) => ({ value: s, label: t(`parents.sources.${s}`) })),
)
const classOptions = computed(() =>
  classes.items.value.map((c) => ({ value: c.id, label: c.name })),
)

const columns = computed<TableColumn[]>(() => [
  { key: 'parent', label: t('parents.cols.parent') },
  { key: 'student', label: t('parents.cols.student'), class: 'hidden md:table-cell' },
  { key: 'status', label: t('parents.cols.status') },
  { key: 'source', label: t('parents.cols.source'), class: 'hidden lg:table-cell' },
  { key: 'actions', label: t('parents.cols.actions'), align: 'right' },
])

const actions = useParentLinkActions(() => load())
const studentName = (r: ParentLinkRow) => r.student?.fullName ?? '-'
const createdBy = (r: ParentLinkRow) =>
  r.createdBy
    ? t('parents.createdByAdmin', { name: r.createdBy.fullName })
    : t('parents.createdByParent')
</script>

<template>
  <section class="card mb-4 p-4" :aria-label="t('parents.filters.label')">
    <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <BaseSelect
        v-model="filters.status"
        :label="t('parents.filters.status')"
        :placeholder="t('parents.filters.allStatuses')"
        :options="statusOptions"
        data-testid="filter-status"
      />
      <BaseSelect
        v-model="filters.source"
        :label="t('parents.filters.source')"
        :placeholder="t('parents.filters.allSources')"
        :options="sourceOptions"
        data-testid="filter-source"
      />
      <BaseSelect
        v-model="filters.classId"
        :label="t('parents.filters.class')"
        :placeholder="t('parents.filters.allClasses')"
        :options="classOptions"
        data-testid="filter-class"
      />
      <div v-if="hasFilters" class="flex items-end">
        <BaseButton variant="ghost" size="sm" @click="resetFilters">
          {{ t('parents.filters.reset') }}
        </BaseButton>
      </div>
    </div>
  </section>

  <div class="card">
    <div v-if="error" class="p-4">
      <EmptyState :title="t('errors.loadFailed')" :description="errorMessage(error, t)">
        <BaseButton variant="secondary" @click="load()">{{ t('common.retry') }}</BaseButton>
      </EmptyState>
    </div>
    <EmptyState
      v-else-if="!loading && rows.length === 0"
      :icon="HeartHandshake"
      :title="hasFilters ? t('parents.empty.filteredTitle') : t('parents.empty.title')"
      :description="hasFilters ? t('parents.empty.filteredText') : t('parents.empty.text')"
    />
    <BaseTable
      v-else
      :columns="columns"
      :rows="rows"
      :loading="loading"
      :caption="t('parents.title')"
    >
      <template #cell-parent="{ row }">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span class="font-medium text-fg" data-testid="link-parent-name">
            {{ row.parent?.fullName }}
          </span>
          <ParentPhoneVerifiedBadge v-if="row.parent?.phoneVerifiedAt" />
        </div>
        <div class="text-xs text-fg-muted">
          {{ formatPhone(row.parent?.phone) }} · {{ t(`parents.relations.${row.relation}`) }}
        </div>
        <!-- Telefonda alohida ustunlar yo'q: o'quvchi va yo'l shu yerda -->
        <div class="mt-0.5 text-xs text-fg-muted md:hidden">
          {{ studentName(row)
          }}<template v-if="row.student?.className"> · {{ row.student.className }}</template>
        </div>
        <div class="mt-0.5 text-xs text-fg-muted lg:hidden">
          {{ t(`parents.sources.${row.source}`) }} · {{ formatDateTimeTashkent(row.createdAt) }}
        </div>
      </template>
      <template #cell-student="{ row }">
        <RouterLink
          v-if="row.student"
          :to="{ name: 'student-profile', params: { id: row.student.id } }"
          class="font-medium text-fg hover:text-primary-600 hover:underline"
        >
          {{ row.student.fullName }}
        </RouterLink>
        <div v-if="row.student?.className" class="text-xs text-fg-muted">
          {{ row.student.className }}
        </div>
      </template>
      <template #cell-status="{ row }">
        <BaseBadge :tone="statusTone(row.status)" data-testid="link-status">
          {{ t(`parents.statuses.${row.status}`) }}
        </BaseBadge>
      </template>
      <template #cell-source="{ row }">
        <div class="text-fg">{{ t(`parents.sources.${row.source}`) }}</div>
        <div class="text-xs text-fg-muted">{{ createdBy(row) }}</div>
        <div class="text-xs text-fg-muted">{{ formatDateTimeTashkent(row.createdAt) }}</div>
      </template>
      <template #cell-actions="{ row }">
        <div class="flex flex-wrap justify-end gap-1.5">
          <BaseButton
            v-if="row.status === 'pending'"
            size="sm"
            variant="secondary"
            :disabled="actions.busyId.value === row.id"
            :aria-label="`${t('parents.actions.confirm')}: ${row.parent?.fullName ?? ''}`"
            data-testid="link-confirm"
            @click="actions.approve(row)"
          >
            <CheckCircle2 class="h-4 w-4" aria-hidden="true" />
            <span class="max-sm:hidden">{{ t('parents.actions.confirm') }}</span>
          </BaseButton>
          <BaseButton
            v-if="row.status !== 'blocked'"
            size="sm"
            variant="secondary"
            :disabled="actions.busyId.value === row.id"
            :aria-label="`${t('parents.actions.block')}: ${row.parent?.fullName ?? ''}`"
            data-testid="link-block"
            @click="actions.block(row, studentName(row))"
          >
            <Ban class="h-4 w-4 text-danger" aria-hidden="true" />
            <span class="max-sm:hidden">{{ t('parents.actions.block') }}</span>
          </BaseButton>
          <BaseButton
            v-else
            size="sm"
            variant="secondary"
            :disabled="actions.busyId.value === row.id"
            :aria-label="`${t('parents.actions.unblock')}: ${row.parent?.fullName ?? ''}`"
            data-testid="link-unblock"
            @click="actions.unblock(row, studentName(row))"
          >
            <CheckCircle2 class="h-4 w-4" aria-hidden="true" />
            <span class="max-sm:hidden">{{ t('parents.actions.unblock') }}</span>
          </BaseButton>
          <BaseButton
            v-if="auth.isSuperadmin && row.parent"
            size="sm"
            variant="secondary"
            :aria-label="`${t('parents.phoneChange.action')}: ${row.parent.fullName}`"
            data-testid="link-phone-change"
            @click="openPhone(row.parent)"
          >
            <Phone class="h-4 w-4" aria-hidden="true" />
            <span class="max-sm:hidden">{{ t('parents.phoneChange.action') }}</span>
          </BaseButton>
          <BaseButton
            size="sm"
            variant="ghost"
            :disabled="actions.busyId.value === row.id"
            :aria-label="`${t('parents.actions.remove')}: ${row.parent?.fullName ?? ''}`"
            data-testid="link-remove"
            @click="actions.remove(row, studentName(row))"
          >
            <Trash2 class="h-4 w-4 text-danger" aria-hidden="true" />
          </BaseButton>
        </div>
      </template>
    </BaseTable>
    <BasePagination
      v-if="total > 0"
      :page="page"
      :total-pages="totalPages"
      :total="total"
      :limit="LIMIT"
      @change="page = $event"
    />
  </div>

  <ParentPhoneChangeModal
    :open="phoneOpen"
    :parent="phoneTarget"
    @close="phoneOpen = false"
    @done="load()"
  />
  <FromPhoneWizard
    :open="wizardOpen"
    :classes="classes.items.value"
    @close="wizardOpen = false"
    @done="load()"
  />
  <ParentsImportWizard :open="importOpen" @close="importOpen = false" @done="load()" />
</template>
