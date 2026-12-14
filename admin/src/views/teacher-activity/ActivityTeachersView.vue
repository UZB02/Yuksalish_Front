<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { AlertTriangle, ArrowDown, ArrowUp, FileSpreadsheet, X } from 'lucide-vue-next'
import { classesApi } from '@/api/classes.api'
import { subjectsApi } from '@/api/subjects.api'
import {
  teacherActivityApi,
  type ActivityTeacherRow,
  type ActivityTeachersReport,
} from '@/api/teacherActivity.api'
import ActivityDistribution from '@/components/teacherActivity/ActivityDistribution.vue'
import ActivityTabs from '@/components/teacherActivity/ActivityTabs.vue'
import LeaveModal from '@/components/teacherActivity/LeaveModal.vue'
import PeriodControls from '@/components/teacherActivity/PeriodControls.vue'
import TeacherDetailDrawer from '@/components/teacherActivity/TeacherDetailDrawer.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue'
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
  activityGroup,
  groupCounts,
  lastActivityDaysAgo,
  lateText,
  overallGradedPct,
  formatLastActivity,
  pctText,
  previousRange,
  rangeLabel,
  sortTeachers,
  STALE_DAYS,
  type ActivityBucket,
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
const groupFilter = ref<ActivityBucket | null>(null)
const showInactive = ref(false)
const sortKey = ref<SortKey>('graded')
const sortDir = ref<SortDir>('asc')
const leave = ref<{ open: boolean; teacher: { id: string; name: string } | null }>({
  open: false,
  teacher: null,
})
const detail = ref<InstanceType<typeof TeacherDetailDrawer> | null>(null)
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
  const params = {
    ...range.value,
    subjectId: subjectId.value,
    classId: classId.value,
    includeInactive: showInactive.value,
  }
  try {
    const [res, prev] = await Promise.all([
      teacherActivityApi.teachers(params),
      // Oldingi teng davr bilan taqqoslash (xato bo'lsa e'tiborsiz)
      teacherActivityApi
        .teachers({
          ...previousRange(range.value),
          subjectId: subjectId.value,
          classId: classId.value,
          includeInactive: showInactive.value,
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

watch([subjectId, classId, showInactive], () => {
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
const counts = computed(() => groupCounts(rows.value, threshold.value))
const visible = computed(() => {
  const list =
    groupFilter.value === null
      ? rows.value
      : rows.value.filter((r) => activityGroup(r, threshold.value) === groupFilter.value)
  return sortTeachers(list, sortKey.value, sortDir.value)
})
/** Bo'lak/legend/chip: bosilsa filtr, qayta bosilsa bekor */
function toggleGroup(g: ActivityBucket) {
  groupFilter.value = groupFilter.value === g ? null : g
}
const overall = computed(() => overallGradedPct(rows.value))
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

const COLUMNS = computed<{ key: SortKey; labelKey: string; align?: 'right' }[]>(() => [
  { key: 'name', labelKey: 'teacherActivity.col.teacher' },
  { key: 'lessons', labelKey: 'teacherActivity.col.lessons', align: 'right' },
  { key: 'graded', labelKey: 'teacherActivity.metric.short' },
  // Davomat faqat dars rejimida o'lchanadi
  ...(lessonMode.value
    ? [
        {
          key: 'attended' as const,
          labelKey: 'teacherActivity.col.attendance',
          align: 'right' as const,
        },
      ]
    : []),
  { key: 'late', labelKey: 'teacherActivity.col.late', align: 'right' },
  { key: 'activeDays', labelKey: 'teacherActivity.col.activeDays', align: 'right' },
  { key: 'last', labelKey: 'teacherActivity.col.lastActivity' },
])

const GROUP_TONE = {
  unused: 'neutral',
  low: 'danger',
  mid: 'warning',
  good: 'success',
  lowData: 'neutral',
  nott: 'warning',
} as const
const BAR_TONE = {
  unused: 'bg-fg-muted',
  low: 'bg-danger',
  mid: 'bg-warning',
  good: 'bg-success',
  lowData: 'bg-border',
  nott: 'bg-border',
} as const
const barTone = (r: ActivityTeacherRow) => BAR_TONE[activityGroup(r, threshold.value)]
const groupOf = (r: ActivityTeacherRow) => activityGroup(r, threshold.value)
const subjectsText = (r: ActivityTeacherRow) => (r.subjects ?? []).join(' · ')
function agoText(r: ActivityTeacherRow): string {
  const d = lastActivityDaysAgo(r.lastActivityAt, today)
  if (d === null) return '—'
  if (d === 0) return t('teacherActivity.ago.today')
  if (d === 1) return t('teacherActivity.ago.yesterday')
  return t('teacherActivity.ago.days', { n: d })
}
const isStale = (r: ActivityTeacherRow) => {
  const d = lastActivityDaysAgo(r.lastActivityAt, today)
  return d !== null && d >= STALE_DAYS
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
      includeInactive: showInactive.value,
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
        <BaseCheckbox
          v-model="showInactive"
          class="sm:ml-auto"
          :label="t('teacherActivity.showInactive')"
          data-testid="show-inactive"
        />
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
        <Skeleton class="h-32" />
        <Skeleton class="h-72" />
      </div>

      <div v-else class="space-y-4" :class="loading ? 'opacity-60' : ''" :aria-busy="loading">
        <ActivityDistribution
          :overall="overall"
          :delta="delta"
          :range-text="rangeText"
          :counts="counts"
          :threshold="threshold"
          :selected="groupFilter"
          @select="toggleGroup"
        />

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

        <section
          v-else
          class="overflow-hidden rounded-xl border border-border bg-surface shadow-card"
        >
          <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <p class="text-sm text-fg-muted" data-testid="shown-count">
              {{ t('teacherActivity.shown', { n: visible.length }) }}
            </p>
            <button
              v-if="groupFilter"
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full border border-primary-600 bg-primary-50 px-3 py-1 text-xs font-medium text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
              :aria-label="t('teacherActivity.dist.filterClear')"
              data-testid="filter-clear"
              @click="groupFilter = null"
            >
              {{
                t('teacherActivity.dist.filterOn', {
                  name: t(`teacherActivity.group.${groupFilter}`),
                })
              }}
              <X class="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span v-if="pendingText" class="text-xs text-fg-muted" data-testid="pending-note">
              {{ pendingText }}
            </span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[720px] text-left text-sm" data-testid="activity-table">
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
                      class="flex items-center gap-2.5 rounded text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
                      :aria-label="t('teacherActivity.openTeacher', { name: r.fullName })"
                      aria-haspopup="dialog"
                      @click.stop="selectedId = r.teacherId"
                    >
                      <span
                        class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-semibold text-primary-700"
                        aria-hidden="true"
                        >{{ initials(r.fullName) }}</span
                      >
                      <span class="min-w-0">
                        <span class="flex items-center gap-2">
                          <span class="font-medium text-fg">{{ r.fullName }}</span>
                          <BaseBadge v-if="!r.isActive">{{ t('common.inactive') }}</BaseBadge>
                        </span>
                        <span
                          v-if="subjectsText(r)"
                          class="block max-w-64 truncate text-xs text-fg-muted"
                          data-testid="row-subjects"
                          >{{ subjectsText(r) }}</span
                        >
                      </span>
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
                  <td v-if="lessonMode" class="px-3 py-2.5 text-right tabular-nums">
                    {{ !r.noTimetable ? pctText(r.attendedPct) : '—' }}
                  </td>
                  <td class="px-3 py-2.5 text-right tabular-nums">
                    {{ lateText(r.avgLateDays, t('teacherActivity.unit.day')) }}
                  </td>
                  <td class="px-3 py-2.5 text-right tabular-nums">{{ r.activeDays }}</td>
                  <td
                    class="whitespace-nowrap px-3 py-2.5"
                    :class="isStale(r) ? 'font-medium text-danger' : 'text-fg-muted'"
                    :title="formatLastActivity(r.lastActivityAt)"
                    data-testid="row-last"
                  >
                    {{ agoText(r) }}
                  </td>
                  <td class="px-3 py-2.5">
                    <BaseBadge :tone="GROUP_TONE[groupOf(r)]">
                      {{ t(`teacherActivity.group.${groupOf(r)}`) }}
                    </BaseBadge>
                  </td>
                </tr>
                <tr v-if="visible.length === 0">
                  <td
                    :colspan="COLUMNS.length + 1"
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
            <span>
              {{ t('teacherActivity.footHint') }}
              <template v-if="!lessonMode"> · {{ t('teacherActivity.kpi.dailyMode') }}</template>
            </span>
            <span v-if="data.lastRun?.finishedAt" data-testid="last-run">
              {{
                t('teacherActivity.lastRun', {
                  at: formatDayTimeTashkent(data.lastRun.finishedAt),
                })
              }}
            </span>
          </p>
        </section>
      </div>
    </template>

    <TeacherDetailDrawer
      ref="detail"
      :teacher-id="selectedId"
      :range="range"
      :threshold="threshold"
      @close="selectedId = null"
      @add-leave="openLeave"
    />

    <LeaveModal
      :open="leave.open"
      :preset="leave.teacher"
      :default-date="today"
      @close="leave.open = false"
      @saved="onLeaveSaved"
    />
  </div>
</template>
