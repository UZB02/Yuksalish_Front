<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { AlertTriangle, ArrowDown, ArrowUp, ChevronRight, FileSpreadsheet } from 'lucide-vue-next'
import { classesApi } from '@/api/classes.api'
import { subjectsApi } from '@/api/subjects.api'
import {
  teacherActivityApi,
  type ActivityTeacherRow,
  type ActivityTeachersReport,
} from '@/api/teacherActivity.api'
import ActivityTabs from '@/components/teacherActivity/ActivityTabs.vue'
import LeaveModal from '@/components/teacherActivity/LeaveModal.vue'
import PeriodControls from '@/components/teacherActivity/PeriodControls.vue'
import TeacherDetailPane from '@/components/teacherActivity/TeacherDetailPane.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useActivityPeriod } from '@/composables/useActivityPeriod'
import { useActivitySettings } from '@/composables/useActivitySettings'
import { useNeedsSchool } from '@/composables/useNeedsSchool'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'
import { formatDayTimeTashkent } from '@/utils/financeFormat'
import {
  activityErrorMessage,
  activityStatus,
  lateText,
  overallAttendedPct,
  overallGradedPct,
  formatLastActivity,
  pctText,
  previousRange,
  rangeLabel,
  sortTeachers,
  statusCounts,
  type ActivityStatus,
  type SortDir,
  type SortKey,
} from '@/utils/teacherActivity'

const { t } = useI18n()
const router = useRouter()
const toast = useToast()
const auth = useAuthStore()
const schoolCtx = useSchoolContextStore()
const needsSchool = useNeedsSchool()

const data = ref<ActivityTeachersReport | null>(null)
const prevPct = ref<number | null>(null)
const loading = ref(false)
const error = ref('')
const subjectId = ref('')
const classId = ref('')
const subjectOptions = ref<{ value: string; label: string }[]>([])
const classOptions = ref<{ value: string; label: string }[]>([])
const candidates = ref(0)
const exporting = ref(false)
const selectedId = ref<string | null>(null)
const statusFilter = ref<ActivityStatus | 'all'>('all')
const sortKey = ref<SortKey>('graded')
const sortDir = ref<SortDir>('asc')
const leave = ref<{ open: boolean; teacher: { id: string; name: string } | null }>({
  open: false,
  teacher: null,
})
const detail = ref<InstanceType<typeof TeacherDetailPane> | null>(null)
let seq = 0

const settings = useActivitySettings()
const threshold = settings.minGradedPct

const { today, period, from, to, range, valid, setPeriod, setFrom, setTo } = useActivityPeriod(
  'lastWeek',
  () => void load(),
)

async function load() {
  if (needsSchool.value) return
  const cur = ++seq
  loading.value = true
  error.value = ''
  const params = { ...range.value, subjectId: subjectId.value, classId: classId.value }
  try {
    const [res, prev] = await Promise.all([
      teacherActivityApi.teachers(params),
      // Oldingi teng davr bilan taqqoslash (xato bo'lsa e'tiborsiz)
      teacherActivityApi
        .teachers({
          ...previousRange(range.value),
          subjectId: subjectId.value,
          classId: classId.value,
        })
        .catch(() => null),
    ])
    if (cur !== seq) return
    data.value = res
    prevPct.value = prev ? overallGradedPct(prev.teachers) : null
    if (selectedId.value && !res.teachers.some((x) => x.teacherId === selectedId.value)) {
      selectedId.value = null
    }
  } catch (e) {
    if (cur !== seq) return
    error.value = activityErrorMessage(e, t)
    data.value = null
  } finally {
    if (cur === seq) loading.value = false
  }
}

async function loadCandidates() {
  try {
    candidates.value = (await teacherActivityApi.warnings({ status: 'candidate' })).warnings.length
  } catch {
    candidates.value = 0
  }
}

async function loadFilters() {
  try {
    const [s, c] = await Promise.all([
      subjectsApi.list({ isActive: true }),
      classesApi.list({ limit: 100 }),
    ])
    subjectOptions.value = s.items
      .filter((x) => x.isActive)
      .map((x) => ({ value: x.id, label: x.name }))
    classOptions.value = c.items
      .filter((x) => !x.isArchived)
      .map((x) => ({ value: x.id, label: x.name }))
  } catch {
    // filtrlar yuklanmasa jadval filtrsiz ishlaydi
  }
}

watch([subjectId, classId], () => {
  if (data.value) void load()
})

function init() {
  if (needsSchool.value) return
  void load()
  void loadCandidates()
  void loadFilters()
  void settings.load()
}
onMounted(init)
// Superadmin maktabni almashtirsa: ma'lumot qayta yuklanadi; tanlovsiz qolsa "Barcha maktablar" ga
watch(
  () => schoolCtx.schoolId,
  () => {
    if (auth.isSuperadmin && !schoolCtx.schoolId) {
      void router.replace({ name: 'teacher-activity-network' })
      return
    }
    selectedId.value = null
    subjectId.value = ''
    classId.value = ''
    init()
  },
)

const rows = computed(() => data.value?.teachers ?? [])
const counts = computed(() => statusCounts(rows.value, threshold.value))
const visible = computed(() => {
  const list =
    statusFilter.value === 'all'
      ? rows.value
      : rows.value.filter((r) => activityStatus(r, threshold.value) === statusFilter.value)
  return sortTeachers(list, sortKey.value, sortDir.value)
})
const overall = computed(() => overallGradedPct(rows.value))
const overallAtt = computed(() => overallAttendedPct(rows.value))
const delta = computed(() =>
  overall.value !== null && prevPct.value !== null
    ? Math.round((overall.value - prevPct.value) * 10) / 10
    : null,
)
const lessonMode = computed(() => data.value?.mode === 'lesson')
const hasPending = computed(() => !!data.value && data.value.pendingFrom <= data.value.to)
const pendingText = computed(() => {
  if (!data.value || !hasPending.value) return ''
  const f = data.value.pendingFrom > data.value.from ? data.value.pendingFrom : data.value.from
  return t('teacherActivity.pendingNote', { range: rangeLabel(f, data.value.to) })
})
const emptyAll = computed(() => !!data.value && rows.value.length === 0)

function sortBy(k: SortKey) {
  if (sortKey.value === k) sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc'
  else {
    sortKey.value = k
    sortDir.value = k === 'name' ? 'asc' : k === 'graded' || k === 'attended' ? 'asc' : 'desc'
  }
}
const ariaSort = (k: SortKey) =>
  sortKey.value === k ? (sortDir.value === 'asc' ? 'ascending' : 'descending') : 'none'

const COLUMNS: { key: SortKey; labelKey: string; align?: 'right' }[] = [
  { key: 'name', labelKey: 'teacherActivity.col.teacher' },
  { key: 'lessons', labelKey: 'teacherActivity.col.lessons', align: 'right' },
  { key: 'graded', labelKey: 'teacherActivity.metric.short' },
  { key: 'attended', labelKey: 'teacherActivity.col.attendance', align: 'right' },
  { key: 'late', labelKey: 'teacherActivity.col.late', align: 'right' },
  { key: 'activeDays', labelKey: 'teacherActivity.col.activeDays', align: 'right' },
  { key: 'last', labelKey: 'teacherActivity.col.lastActivity' },
]

const STATUS_TONE = { bad: 'danger', ok: 'success', low: 'neutral', nott: 'warning' } as const
const CHIPS: (ActivityStatus | 'all')[] = ['all', 'bad', 'ok', 'low', 'nott']
const chipCount = (k: ActivityStatus | 'all') => (k === 'all' ? rows.value.length : counts.value[k])
const barTone = (r: ActivityTeacherRow) => {
  const s = activityStatus(r, threshold.value)
  return s === 'bad' ? 'bg-danger' : s === 'ok' ? 'bg-success' : 'bg-border'
}
const barWidth = (v: number | null) => `${Math.max(0, Math.min(100, v ?? 0))}%`
const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')

async function exportExcel() {
  exporting.value = true
  try {
    await teacherActivityApi.exportXlsx({
      ...range.value,
      subjectId: subjectId.value,
      classId: classId.value,
    })
  } catch (e) {
    toast.error(activityErrorMessage(e, t))
  } finally {
    exporting.value = false
  }
}

function openLeave(id: string, name: string) {
  leave.value = { open: true, teacher: { id, name } }
}
function onLeaveSaved() {
  leave.value.open = false
  void detail.value?.reload()
  void load()
}
const toNetwork = () => void router.push({ name: 'teacher-activity-network' })
const rangeText = computed(() => rangeLabel(from.value, to.value))
</script>

<template>
  <div>
    <nav v-if="auth.isSuperadmin" class="mb-2 text-sm text-fg-muted" aria-label="breadcrumb">
      <button
        type="button"
        class="rounded text-primary-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
        data-testid="crumb-network"
        @click="toNetwork"
      >
        {{ t('teacherActivity.network.title') }}
      </button>
      <span aria-hidden="true"> › </span>
      <span class="text-fg">{{ schoolCtx.selectedSchool?.name ?? '' }}</span>
    </nav>

    <PageHeader :title="t('teacherActivity.title')" :description="t('teacherActivity.metric.hint')">
      <template #actions>
        <BaseButton
          variant="secondary"
          :loading="exporting"
          :disabled="!valid || needsSchool"
          data-testid="export-btn"
          @click="exportExcel"
        >
          <FileSpreadsheet class="h-4 w-4" aria-hidden="true" />
          {{ t('teacherActivity.export') }}
        </BaseButton>
      </template>
    </PageHeader>

    <ActivityTabs :candidates="candidates" />

    <EmptyState
      v-if="needsSchool"
      :title="t('teacherActivity.needSchool')"
      :description="t('teacherActivity.needSchoolHint')"
    >
      <BaseButton @click="toNetwork">{{ t('teacherActivity.network.title') }}</BaseButton>
    </EmptyState>

    <template v-else>
      <div class="mb-4 flex flex-wrap items-center gap-2">
        <PeriodControls
          :period="period"
          :from="from"
          :to="to"
          @update:period="setPeriod"
          @update:from="setFrom"
          @update:to="setTo"
        />
        <div class="w-44">
          <BaseSelect
            v-model="subjectId"
            :options="[
              { value: '', label: t('teacherActivity.filter.allSubjects') },
              ...subjectOptions,
            ]"
            :aria-label="t('teacherActivity.filter.subject')"
            data-testid="filter-subject"
          />
        </div>
        <div class="w-40">
          <BaseSelect
            v-model="classId"
            :options="[
              { value: '', label: t('teacherActivity.filter.allClasses') },
              ...classOptions,
            ]"
            :aria-label="t('teacherActivity.filter.class')"
            data-testid="filter-class"
          />
        </div>
      </div>

      <p
        v-if="settings.enabled.value === false"
        class="mb-4 rounded-lg border border-border bg-surface-muted px-3 py-2 text-sm text-fg-muted"
        data-testid="disabled-note"
      >
        {{ t('teacherActivity.disabledNote') }}
      </p>

      <EmptyState v-if="error" :title="t('teacherActivity.loadFailed')" :description="error">
        <BaseButton data-testid="activity-retry" @click="load">{{ t('common.retry') }}</BaseButton>
      </EmptyState>

      <div v-else-if="!data" class="space-y-4" role="status" data-testid="activity-skeleton">
        <span class="sr-only">{{ t('common.loading') }}</span>
        <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Skeleton v-for="i in 4" :key="i" class="h-20" />
        </div>
        <Skeleton class="h-72" />
      </div>

      <div v-else class="space-y-4" :class="loading ? 'opacity-60' : ''" :aria-busy="loading">
        <div class="grid grid-cols-2 gap-3 xl:grid-cols-4" data-testid="activity-kpis">
          <div class="rounded-xl border border-border bg-surface p-4 shadow-card">
            <p class="text-xs text-fg-muted">{{ t('teacherActivity.metric.name') }}</p>
            <p class="mt-1 text-2xl font-bold tabular-nums text-fg" data-testid="kpi-graded">
              {{ pctText(overall) }}
            </p>
            <p
              v-if="delta !== null"
              class="mt-0.5 text-xs"
              :class="delta >= 0 ? 'text-success' : 'text-danger'"
              data-testid="kpi-delta"
            >
              {{ delta >= 0 ? '▲' : '▼' }} {{ Math.abs(delta) }}%
              {{ t('teacherActivity.kpi.vsPrev') }}
            </p>
            <p v-else class="mt-0.5 text-xs text-fg-muted">{{ rangeText }}</p>
          </div>
          <div class="rounded-xl border border-border bg-surface p-4 shadow-card">
            <p class="text-xs text-fg-muted">{{ t('teacherActivity.kpi.attendance') }}</p>
            <p class="mt-1 text-2xl font-bold tabular-nums text-fg" data-testid="kpi-attendance">
              {{ lessonMode ? pctText(overallAtt) : '—' }}
            </p>
            <p class="mt-0.5 text-xs text-fg-muted">
              {{
                lessonMode
                  ? t('teacherActivity.kpi.lessonMode')
                  : t('teacherActivity.kpi.dailyMode')
              }}
            </p>
          </div>
          <div class="rounded-xl border border-border bg-surface p-4 shadow-card">
            <p class="text-xs text-fg-muted">{{ t('teacherActivity.kpi.low') }}</p>
            <p class="mt-1 text-2xl font-bold tabular-nums text-danger" data-testid="kpi-low">
              {{ counts.bad }}
            </p>
            <p class="mt-0.5 text-xs text-fg-muted">
              {{ t('teacherActivity.kpi.ofTeachers', { n: rows.length }) }}
            </p>
          </div>
          <div class="rounded-xl border border-border bg-surface p-4 shadow-card">
            <p class="text-xs text-fg-muted">{{ t('teacherActivity.kpi.noTimetable') }}</p>
            <p class="mt-1 text-2xl font-bold tabular-nums text-warning" data-testid="kpi-nott">
              {{ counts.nott }}
            </p>
            <p class="mt-0.5 text-xs text-fg-muted">{{ t('teacherActivity.kpi.noPct') }}</p>
          </div>
        </div>

        <div
          v-if="candidates > 0"
          class="flex flex-wrap items-center gap-3 rounded-xl border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-fg"
          role="status"
          data-testid="candidates-banner"
        >
          <AlertTriangle class="h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
          <span class="min-w-0 flex-1">
            <b>{{ t('teacherActivity.banner.title', { n: candidates }) }}</b>
            {{ t('teacherActivity.banner.text') }}
          </span>
          <BaseButton
            size="sm"
            variant="secondary"
            data-testid="candidates-review"
            @click="router.push({ name: 'teacher-activity-warnings' })"
          >
            {{ t('teacherActivity.banner.review') }}
          </BaseButton>
        </div>

        <EmptyState
          v-if="emptyAll"
          :title="t('teacherActivity.empty')"
          :description="t('teacherActivity.emptyHint')"
          data-testid="activity-empty"
        />

        <div v-else class="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section class="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
            <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div
                class="flex flex-wrap gap-1.5"
                role="group"
                :aria-label="t('teacherActivity.filter.status')"
              >
                <button
                  v-for="k in CHIPS"
                  :key="k"
                  type="button"
                  class="rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
                  :class="
                    statusFilter === k
                      ? 'border-primary-600 bg-primary-50 text-primary-700'
                      : 'border-border text-fg-muted hover:bg-surface-muted'
                  "
                  :aria-pressed="statusFilter === k"
                  :data-testid="`chip-${k}`"
                  @click="statusFilter = k"
                >
                  {{ t(`teacherActivity.chip.${k}`) }} {{ chipCount(k) }}
                </button>
              </div>
              <span v-if="pendingText" class="text-xs text-fg-muted" data-testid="pending-note">
                {{ pendingText }}
              </span>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full min-w-[760px] text-left text-sm" data-testid="activity-table">
                <caption class="sr-only">
                  {{
                    t('teacherActivity.title')
                  }}
                </caption>
                <thead>
                  <tr class="border-y border-border text-xs text-fg-muted">
                    <th
                      v-for="c in COLUMNS"
                      :key="c.key"
                      scope="col"
                      class="px-3 py-2 font-medium"
                      :class="c.align === 'right' ? 'text-right' : ''"
                      :aria-sort="ariaSort(c.key)"
                    >
                      <button
                        type="button"
                        class="inline-flex items-center gap-1 rounded hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
                        :data-testid="`sort-${c.key}`"
                        @click="sortBy(c.key)"
                      >
                        {{ t(c.labelKey) }}
                        <component
                          :is="sortDir === 'asc' ? ArrowUp : ArrowDown"
                          v-if="sortKey === c.key"
                          class="h-3 w-3"
                          aria-hidden="true"
                        />
                      </button>
                    </th>
                    <th scope="col" class="px-3 py-2 font-medium">
                      {{ t('teacherActivity.col.status') }}
                    </th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border">
                  <tr
                    v-for="r in visible"
                    :key="r.teacherId"
                    class="cursor-pointer hover:bg-surface-muted/50"
                    :class="selectedId === r.teacherId ? 'bg-primary-50/60' : ''"
                    :data-testid="`activity-row-${r.teacherId}`"
                    @click="selectedId = r.teacherId"
                  >
                    <td class="px-3 py-2.5">
                      <button
                        type="button"
                        class="flex items-center gap-2 rounded text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
                        :aria-pressed="selectedId === r.teacherId"
                        :aria-label="t('teacherActivity.openTeacher', { name: r.fullName })"
                        @click.stop="selectedId = r.teacherId"
                      >
                        <span
                          class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-semibold text-primary-700"
                          aria-hidden="true"
                          >{{ initials(r.fullName) }}</span
                        >
                        <span class="font-medium text-fg">{{ r.fullName }}</span>
                        <BaseBadge v-if="!r.isActive">{{ t('common.inactive') }}</BaseBadge>
                      </button>
                    </td>
                    <td class="px-3 py-2.5 text-right tabular-nums">
                      <template v-if="r.noTimetable">—</template>
                      <template v-else>{{ r.graded }} / {{ r.planned }}</template>
                    </td>
                    <td class="px-3 py-2.5">
                      <div
                        v-if="r.gradedPct !== null && !r.noTimetable"
                        class="flex items-center gap-2"
                      >
                        <div
                          class="h-1.5 w-14 overflow-hidden rounded-full bg-surface-muted"
                          aria-hidden="true"
                        >
                          <div
                            class="h-full rounded-full"
                            :class="barTone(r)"
                            :style="{ width: barWidth(r.gradedPct) }"
                          />
                        </div>
                        <span class="w-10 tabular-nums">{{ pctText(r.gradedPct) }}</span>
                      </div>
                      <span v-else class="text-fg-muted">—</span>
                    </td>
                    <td class="px-3 py-2.5 text-right tabular-nums">
                      {{ lessonMode && !r.noTimetable ? pctText(r.attendedPct) : '—' }}
                    </td>
                    <td class="px-3 py-2.5 text-right tabular-nums">
                      {{ lateText(r.avgLateDays, t('teacherActivity.unit.day')) }}
                    </td>
                    <td class="px-3 py-2.5 text-right tabular-nums">{{ r.activeDays }}</td>
                    <td class="px-3 py-2.5 text-fg-muted">
                      {{ formatLastActivity(r.lastActivityAt) }}
                    </td>
                    <td class="px-3 py-2.5">
                      <BaseBadge :tone="STATUS_TONE[activityStatus(r, threshold)]">
                        {{ t(`teacherActivity.status.${activityStatus(r, threshold)}`) }}
                      </BaseBadge>
                    </td>
                  </tr>
                  <tr v-if="visible.length === 0">
                    <td
                      colspan="8"
                      class="px-3 py-8 text-center text-sm text-fg-muted"
                      data-testid="activity-no-match"
                    >
                      {{ t('common.noResults') }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p
              class="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2 text-xs text-fg-muted"
            >
              <span>{{ t('teacherActivity.footHint') }}</span>
              <span v-if="data.lastRun?.finishedAt" data-testid="last-run">
                {{
                  t('teacherActivity.lastRun', {
                    at: formatDayTimeTashkent(data.lastRun.finishedAt),
                  })
                }}
              </span>
            </p>
          </section>

          <TeacherDetailPane
            v-if="selectedId"
            ref="detail"
            :teacher-id="selectedId"
            :range="range"
            :threshold="threshold"
            :can-manage="true"
            @add-leave="openLeave"
          />
          <aside
            v-else
            class="flex items-center gap-2 rounded-xl border border-dashed border-border bg-surface p-6 text-sm text-fg-muted"
            data-testid="pane-placeholder"
          >
            <ChevronRight class="h-4 w-4 shrink-0" aria-hidden="true" />
            {{ t('teacherActivity.pane.pick') }}
          </aside>
        </div>
      </div>
    </template>

    <LeaveModal
      :open="leave.open"
      :preset="leave.teacher"
      :default-date="today"
      @close="leave.open = false"
      @saved="onLeaveSaved"
    />
  </div>
</template>
