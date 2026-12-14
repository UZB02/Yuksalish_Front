<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { subjectsApi } from '@/api/subjects.api'
import { teacherActivityApi, type ActivityWeeksReport } from '@/api/teacherActivity.api'
import ActivityTabs from '@/components/teacherActivity/ActivityTabs.vue'
import LeaveModal from '@/components/teacherActivity/LeaveModal.vue'
import TeacherDetailDrawer from '@/components/teacherActivity/TeacherDetailDrawer.vue'
import WeeksHeatmap from '@/components/teacherActivity/WeeksHeatmap.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useNeedsSchool } from '@/composables/useNeedsSchool'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'
import { todayTashkent } from '@/utils/scoring'
import { addDaysIso } from '@/utils/timetable'
import {
  activityErrorMessage,
  groupHeatTeachers,
  WEEK_OPTIONS,
  type HeatSort,
} from '@/utils/teacherActivity'

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const schoolCtx = useSchoolContextStore()
const needsSchool = useNeedsSchool()

const data = ref<ActivityWeeksReport | null>(null)
const loading = ref(false)
const error = ref('')
const weekCount = ref<number>(WEEK_OPTIONS[0])
const subjectId = ref('')
const showInactive = ref(false)
const sort = ref<HeatSort>('last')
const subjectOptions = ref<{ value: string; label: string }[]>([])
const candidates = ref(0)
const selected = ref<{ id: string; week: string | null } | null>(null)
const leave = ref<{ open: boolean; teacher: { id: string; name: string } | null }>({
  open: false,
  teacher: null,
})
const detail = ref<InstanceType<typeof TeacherDetailDrawer> | null>(null)
const today = todayTashkent()
let seq = 0

async function load() {
  if (needsSchool.value) return
  const cur = ++seq
  loading.value = true
  error.value = ''
  try {
    const res = await teacherActivityApi.weeks({
      weeks: weekCount.value,
      subjectId: subjectId.value,
      includeInactive: showInactive.value,
    })
    if (cur !== seq) return
    data.value = res
  } catch (e) {
    if (cur !== seq) return
    error.value = activityErrorMessage(e, t)
    data.value = null
  } finally {
    if (cur === seq) loading.value = false
  }
}

async function loadAux() {
  try {
    candidates.value = (await teacherActivityApi.warnings({ status: 'candidate' })).warnings.length
  } catch {
    candidates.value = 0
  }
  try {
    const s = await subjectsApi.list({ isActive: true })
    subjectOptions.value = s.items
      .filter((x) => x.isActive)
      .map((x) => ({ value: x.id, label: x.name }))
  } catch {
    // filtr yuklanmasa xarita filtrsiz ishlaydi
  }
}

watch([weekCount, subjectId, showInactive], () => {
  if (data.value) void load()
})
function init() {
  if (needsSchool.value) return
  void load()
  void loadAux()
}
onMounted(init)
watch(
  () => schoolCtx.schoolId,
  () => {
    if (auth.isSuperadmin && !schoolCtx.schoolId) {
      void router.replace({ name: 'teacher-activity-network' })
      return
    }
    selected.value = null
    subjectId.value = ''
    init()
  },
)

const threshold = computed(() => data.value?.threshold ?? 70)
const groups = computed(() =>
  data.value ? groupHeatTeachers(data.value.teachers, threshold.value, sort.value) : [],
)
const empty = computed(() => !!data.value && data.value.teachers.length === 0)

/** Drawer davri: bosilgan hafta, aks holda oxirgi hafta */
const drawerRange = computed(() => {
  const ws = data.value?.weeks ?? []
  const last = ws[ws.length - 1]
  const start = selected.value?.week ?? last?.weekStart ?? today
  return { from: start, to: addDaysIso(start, 6) }
})

const WEEK_LABEL = (n: number) => t('teacherActivity.weeks.n', { n })
const toNetwork = () => void router.push({ name: 'teacher-activity-network' })
function openLeave(id: string, name: string) {
  leave.value = { open: true, teacher: { id, name } }
}
function onLeaveSaved() {
  leave.value.open = false
  void detail.value?.reload()
  void load()
}
</script>

<template>
  <div>
    <nav v-if="auth.isSuperadmin" class="mb-2 text-sm text-fg-muted" aria-label="breadcrumb">
      <button
        type="button"
        class="rounded text-primary-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
        @click="toNetwork"
      >
        {{ t('teacherActivity.network.title') }}
      </button>
      <span aria-hidden="true"> › </span>
      <span class="text-fg">{{ schoolCtx.selectedSchool?.name ?? '' }}</span>
    </nav>

    <PageHeader
      :title="t('teacherActivity.title')"
      :description="t('teacherActivity.metric.hint')"
    />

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
        <div
          class="flex overflow-hidden rounded-lg border border-border bg-surface"
          role="group"
          :aria-label="t('teacherActivity.weeks.count')"
        >
          <button
            v-for="n in WEEK_OPTIONS"
            :key="n"
            type="button"
            class="px-3 py-1.5 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-600"
            :class="
              weekCount === n
                ? 'bg-primary-600 text-surface'
                : 'text-fg-muted hover:bg-surface-muted'
            "
            :aria-pressed="weekCount === n"
            :data-testid="`weeks-${n}`"
            @click="weekCount = n"
          >
            {{ WEEK_LABEL(n) }}
          </button>
        </div>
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
        <div class="w-56">
          <BaseSelect
            v-model="sort"
            :options="[
              { value: 'last', label: t('teacherActivity.weeks.sortLast') },
              { value: 'trend', label: t('teacherActivity.weeks.sortTrend') },
              { value: 'name', label: t('teacherActivity.weeks.sortName') },
            ]"
            :aria-label="t('teacherActivity.weeks.sort')"
            data-testid="heat-sort"
          />
        </div>
        <BaseCheckbox
          v-model="showInactive"
          class="sm:ml-auto"
          :label="t('teacherActivity.showInactive')"
          data-testid="show-inactive"
        />
      </div>

      <EmptyState v-if="error" :title="t('teacherActivity.loadFailed')" :description="error">
        <BaseButton data-testid="activity-retry" @click="load">{{ t('common.retry') }}</BaseButton>
      </EmptyState>

      <div v-else-if="!data" class="space-y-3" role="status" data-testid="weeks-skeleton">
        <span class="sr-only">{{ t('common.loading') }}</span>
        <Skeleton class="h-96" />
      </div>

      <EmptyState
        v-else-if="empty"
        :title="t('teacherActivity.weeks.empty')"
        :description="t('teacherActivity.emptyHint')"
        data-testid="weeks-empty"
      />

      <div v-else :class="loading ? 'opacity-60' : ''" :aria-busy="loading">
        <WeeksHeatmap
          :weeks="data.weeks"
          :groups="groups"
          :threshold="threshold"
          @select="(id, week) => (selected = { id, week })"
        />
      </div>
    </template>

    <TeacherDetailDrawer
      ref="detail"
      :teacher-id="selected?.id ?? null"
      :range="drawerRange"
      :threshold="threshold"
      @close="selected = null"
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
