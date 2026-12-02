<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Download, Users } from 'lucide-vue-next'
import { toApiError, type ApiError } from '@/api/errors'
import { parentsApi } from '@/api/parents.api'
import type {
  ParentsCoverage,
  ParentsCoverageFilter,
  ParentsCoverageStatus,
  ParentsCoverageStudent,
} from '@/api/types'
import CoveragePct from '@/components/parents/CoveragePct.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import BaseTable, { type TableColumn } from '@/components/ui/BaseTable.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useToast } from '@/composables/useToast'
import { errorMessage } from '@/utils/errors'
import { PARENT_SOURCES } from '@/utils/parents'

const { t } = useI18n()
const toast = useToast()
const LIMIT = 20
const FILTERS: ParentsCoverageFilter[] = ['no_parent', 'not_activated', 'no_telegram', 'no_phone']

// --- umumiy ko'rsatkichlar ---
const stats = ref<ParentsCoverage | null>(null)
const statsLoading = ref(true)
const statsError = ref<ApiError | null>(null)

async function loadStats() {
  statsLoading.value = true
  statsError.value = null
  try {
    stats.value = await parentsApi.stats()
  } catch (e) {
    stats.value = null
    statsError.value = toApiError(e)
  } finally {
    statsLoading.value = false
  }
}

const kpis = computed(() => {
  const s = stats.value
  if (!s) return []
  return [
    { key: 'students', value: String(s.students) },
    { key: 'withParent', value: String(s.withParent), pct: s.withParentPct },
    { key: 'activated', value: String(s.activated), pct: s.activatedPct },
    { key: 'telegram', value: String(s.telegram), pct: s.telegramPct },
    { key: 'noPhone', value: String(s.noPhone) },
    { key: 'pendingLinks', value: String(s.pendingLinks) },
    { key: 'unusedInvites', value: String(s.unusedInvites) },
  ]
})

const classRows = computed(() => (stats.value?.classes ?? []).map((c) => ({ ...c, id: c.classId })))

const classColumns = computed<TableColumn[]>(() => [
  { key: 'class', label: t('parents.coverage.colClass') },
  { key: 'students', label: t('parents.coverage.colStudents'), align: 'right' },
  { key: 'withParent', label: t('parents.coverage.colWithParent') },
  { key: 'activated', label: t('parents.coverage.colActivated') },
  { key: 'telegram', label: t('parents.coverage.colTelegram'), class: 'hidden sm:table-cell' },
  {
    key: 'noPhone',
    label: t('parents.coverage.colNoPhone'),
    align: 'right',
    class: 'hidden sm:table-cell',
  },
])

// --- o'quvchilar ro'yxati ---
const filter = ref<ParentsCoverageFilter | ''>('')
const classId = ref('')
const page = ref(1)
const rows = ref<ParentsCoverageStudent[]>([])
const total = ref(0)
const totalPages = ref(1)
const loading = ref(true)
const error = ref<ApiError | null>(null)
let seq = 0

async function loadStudents() {
  const current = ++seq
  loading.value = true
  error.value = null
  try {
    const res = await parentsApi.statsStudents({
      page: page.value,
      limit: LIMIT,
      classId: classId.value || undefined,
      filter: filter.value || undefined,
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

watch([filter, classId], () => {
  if (page.value !== 1) page.value = 1
  else void loadStudents()
})
watch(page, () => loadStudents())
onMounted(() => {
  void loadStats()
  void loadStudents()
})

function reloadAll() {
  void loadStats()
  void loadStudents()
}

const classOptions = computed(() =>
  (stats.value?.classes ?? []).map((c) => ({ value: c.classId, label: c.className })),
)
const className = (id: string) =>
  stats.value?.classes.find((c) => c.classId === id)?.className ?? ''

const studentsEl = ref<HTMLElement | null>(null)
function pickClass(id: string) {
  classId.value = id
  studentsEl.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
}

const studentColumns = computed<TableColumn[]>(() => [
  { key: 'student', label: t('parents.coverage.colStudent') },
  { key: 'status', label: t('parents.coverage.colStatus') },
  { key: 'actions', label: t('parents.coverage.colActions'), align: 'right' },
])
function statusTone(s: ParentsCoverageStatus) {
  if (s === 'activated') return 'success'
  if (s === 'not_activated') return 'warning'
  return 'danger'
}

// --- Excel ---
const exporting = ref(false)
async function exportXlsx() {
  if (exporting.value) return
  exporting.value = true
  try {
    const name = await parentsApi.exportCoverage()
    toast.success(t('parents.coverage.exported', { name }))
  } catch {
    toast.error(t('parents.coverage.exportFailed'))
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <div class="mb-3 flex justify-end">
    <BaseButton
      variant="secondary"
      :disabled="exporting"
      data-testid="coverage-export"
      @click="exportXlsx"
    >
      <Download class="h-4 w-4" aria-hidden="true" /> {{ t('parents.coverage.export') }}
    </BaseButton>
  </div>

  <div v-if="statsError" class="card mb-4 p-4">
    <EmptyState
      :title="t('parents.coverage.loadFailed')"
      :description="errorMessage(statsError, t)"
    >
      <BaseButton variant="secondary" @click="reloadAll()">{{ t('common.retry') }}</BaseButton>
    </EmptyState>
  </div>
  <template v-else>
    <section
      class="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
      :aria-label="t('parents.coverage.kpiLabel')"
      :aria-busy="statsLoading"
    >
      <template v-if="statsLoading">
        <Skeleton v-for="i in 7" :key="i" class="h-20 w-full" />
      </template>
      <div
        v-for="k in kpis"
        v-else
        :key="k.key"
        class="card p-3 sm:p-4"
        :data-testid="`kpi-${k.key}`"
      >
        <div class="text-xs text-fg-muted">{{ t(`parents.coverage.${k.key}`) }}</div>
        <div class="mt-1 flex items-baseline gap-2">
          <span class="text-2xl font-semibold text-fg">{{ k.value }}</span>
          <span v-if="k.pct !== undefined" class="text-sm text-fg-muted">{{ k.pct }}%</span>
        </div>
      </div>
    </section>

    <section
      v-if="stats && stats.students > 0"
      class="card mb-4 p-4"
      :aria-label="t('parents.coverage.sourcesTitle')"
    >
      <h2 class="mb-2 text-sm font-semibold text-fg">{{ t('parents.coverage.sourcesTitle') }}</h2>
      <ul class="flex flex-wrap gap-2" data-testid="coverage-sources">
        <li v-for="s in PARENT_SOURCES" :key="s">
          <BaseBadge tone="neutral">
            {{ t(`parents.sources.${s}`) }}: {{ stats.linksBySource[s] ?? 0 }}
          </BaseBadge>
        </li>
      </ul>
    </section>

    <div v-if="stats && stats.students === 0" class="card mb-4">
      <EmptyState
        :icon="Users"
        :title="t('parents.coverage.noStudents')"
        :description="t('parents.coverage.noStudentsText')"
      />
    </div>

    <section v-if="stats && stats.classes.length" class="card mb-4">
      <h2 class="px-4 pt-4 text-sm font-semibold text-fg">
        {{ t('parents.coverage.classesTitle') }}
      </h2>
      <BaseTable
        :columns="classColumns"
        :rows="classRows"
        :caption="t('parents.coverage.classesTitle')"
      >
        <template #cell-class="{ row }">
          <button
            type="button"
            class="rounded font-medium text-fg hover:text-primary-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
            :aria-label="t('parents.coverage.openClass', { name: row.className })"
            data-testid="coverage-class-row"
            @click="pickClass(row.classId)"
          >
            {{ row.className }}
          </button>
        </template>
        <template #cell-students="{ row }">{{ row.students }}</template>
        <template #cell-withParent="{ row }">
          <CoveragePct :value="row.withParentPct" :label="t('parents.coverage.colWithParent')" />
        </template>
        <template #cell-activated="{ row }">
          <CoveragePct :value="row.activatedPct" :label="t('parents.coverage.colActivated')" />
        </template>
        <template #cell-telegram="{ row }">
          <CoveragePct :value="row.telegramPct" :label="t('parents.coverage.colTelegram')" />
        </template>
        <template #cell-noPhone="{ row }">{{ row.noPhone }}</template>
      </BaseTable>
    </section>
  </template>

  <section ref="studentsEl" :aria-label="t('parents.coverage.studentsTitle')">
    <div class="card mb-4 p-4">
      <div class="grid gap-3 sm:grid-cols-[1fr_14rem] sm:items-end">
        <div
          class="flex flex-wrap gap-2"
          role="group"
          :aria-label="t('parents.coverage.filters.label')"
        >
          <button
            type="button"
            class="h-9 rounded-lg px-3 text-sm font-medium"
            :class="!filter ? 'bg-primary-100 text-primary-700' : 'text-fg-muted hover:text-fg'"
            :aria-pressed="!filter"
            data-testid="cov-filter-all"
            @click="filter = ''"
          >
            {{ t('parents.coverage.filters.all') }}
          </button>
          <button
            v-for="f in FILTERS"
            :key="f"
            type="button"
            class="h-9 rounded-lg px-3 text-sm font-medium"
            :class="
              filter === f ? 'bg-primary-100 text-primary-700' : 'text-fg-muted hover:text-fg'
            "
            :aria-pressed="filter === f"
            :data-testid="`cov-filter-${f}`"
            @click="filter = f"
          >
            {{ t(`parents.coverage.filters.${f}`) }}
          </button>
        </div>
        <BaseSelect
          v-model="classId"
          :label="t('parents.coverage.filters.class')"
          :placeholder="t('parents.coverage.filters.allClasses')"
          :options="classOptions"
          data-testid="cov-class"
        />
      </div>
    </div>

    <div class="card">
      <div v-if="error" class="p-4">
        <EmptyState :title="t('errors.loadFailed')" :description="errorMessage(error, t)">
          <BaseButton variant="secondary" @click="loadStudents()">{{
            t('common.retry')
          }}</BaseButton>
        </EmptyState>
      </div>
      <EmptyState
        v-else-if="!loading && rows.length === 0"
        :icon="Users"
        :title="t('parents.coverage.empty')"
      />
      <BaseTable
        v-else
        :columns="studentColumns"
        :rows="rows"
        :loading="loading"
        :caption="t('parents.coverage.studentsTitle')"
      >
        <template #cell-student="{ row }">
          <div class="font-medium text-fg" data-testid="cov-student-name">{{ row.fullName }}</div>
          <div class="text-xs text-fg-muted">{{ row.className }}</div>
        </template>
        <template #cell-status="{ row }">
          <div class="flex flex-wrap items-center gap-1">
            <BaseBadge :tone="statusTone(row.status)" data-testid="cov-status">
              {{ t(`parents.coverage.status.${row.status}`) }}
            </BaseBadge>
            <BaseBadge v-if="row.telegramLinked" tone="info">
              {{ t('parents.coverage.telegramYes') }}
            </BaseBadge>
            <BaseBadge v-if="!row.hasParentPhone" tone="neutral">
              {{ t('parents.coverage.filters.no_phone') }}
            </BaseBadge>
          </div>
          <div v-if="row.pendingLinks || row.unusedInvites" class="mt-0.5 text-xs text-fg-muted">
            <span v-if="row.pendingLinks">{{
              t('parents.coverage.pending', { n: row.pendingLinks })
            }}</span>
            <span v-if="row.pendingLinks && row.unusedInvites"> · </span>
            <span v-if="row.unusedInvites">{{
              t('parents.coverage.invites', { n: row.unusedInvites })
            }}</span>
          </div>
        </template>
        <template #cell-actions="{ row }">
          <div class="flex flex-wrap justify-end gap-1.5">
            <RouterLink
              :to="{ name: 'student-profile', params: { id: row.id } }"
              class="inline-flex h-8 items-center rounded-lg border border-border px-2.5 text-sm font-medium text-fg hover:bg-surface-muted"
              :aria-label="t('parents.coverage.profileAria', { name: row.fullName })"
              data-testid="cov-profile"
            >
              {{ t('parents.coverage.profile') }}
            </RouterLink>
            <RouterLink
              :to="{ name: 'class-detail', params: { id: row.classId } }"
              class="inline-flex h-8 items-center rounded-lg border border-border px-2.5 text-sm font-medium text-fg hover:bg-surface-muted"
              :aria-label="
                t('parents.coverage.classInvitesAria', {
                  name: row.className || className(row.classId),
                })
              "
              data-testid="cov-class-invites"
            >
              {{ t('parents.coverage.classInvites') }}
            </RouterLink>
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
  </section>
</template>
