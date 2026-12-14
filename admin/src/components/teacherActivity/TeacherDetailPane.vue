<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import {
  teacherActivityApi,
  type ActivityTeacherDetail,
  type ActivityWarning,
} from '@/api/teacherActivity.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import {
  activityErrorMessage,
  activityGroup,
  formatLastActivity,
  trendRange,
  lateText,
  pctText,
  weekLabel,
  type DateRange,
} from '@/utils/teacherActivity'
import TrendChart, { type TrendPoint } from './TrendChart.vue'

const props = defineProps<{
  teacherId: string
  range: DateRange
  /** Ogohlantirish chegarasi (%), chiziq uchun */
  threshold: number
  /** Ogohlantirishlar tarixi va "Ta'til qo'shish" ko'rinadimi */
  canManage: boolean
}>()
const emit = defineEmits<{ 'add-leave': [teacherId: string, teacherName: string] }>()

const { t } = useI18n()
const router = useRouter()
const detail = ref<ActivityTeacherDetail | null>(null)
const trendWeeks = ref<ActivityTeacherDetail['weeks']>([])
const warnings = ref<ActivityWarning[]>([])
const loading = ref(false)
const error = ref('')
let seq = 0

async function load() {
  const cur = ++seq
  loading.value = true
  error.value = ''
  try {
    const tr = trendRange(props.range)
    const sameRange = tr.from === props.range.from
    const [d, w, trendD] = await Promise.all([
      teacherActivityApi.teacher(props.teacherId, props.range),
      props.canManage
        ? teacherActivityApi.warnings({ teacherId: props.teacherId }).catch(() => null)
        : Promise.resolve(null),
      // Trend doim ~8 hafta: tanlangan davr qisqa bo'lsa alohida so'rov
      sameRange
        ? Promise.resolve(null)
        : teacherActivityApi.teacher(props.teacherId, tr).catch(() => null),
    ])
    if (cur !== seq) return
    detail.value = d
    trendWeeks.value = (trendD ?? d).weeks
    warnings.value = w?.warnings ?? []
  } catch (e) {
    if (cur !== seq) return
    error.value = activityErrorMessage(e, t)
    detail.value = null
  } finally {
    if (cur === seq) loading.value = false
  }
}
watch(() => [props.teacherId, props.range.from, props.range.to], load, { immediate: true })
defineExpose({ reload: load })

const status = computed(() =>
  detail.value ? activityGroup(detail.value.summary, props.threshold) : null,
)
const STATUS_TONE = {
  unused: 'neutral',
  low: 'danger',
  mid: 'warning',
  good: 'success',
  lowData: 'neutral',
  nott: 'warning',
} as const

/** Jurnal: birinchi sinf×fan juftligi (davr va o'qituvchi bilan) */
const journalTarget = computed(() => {
  const c = detail.value?.classSubjects[0]
  return c ? { classId: c.classId, subjectId: c.subjectId } : null
})
function openJournal() {
  if (!journalTarget.value || !detail.value) return
  void router.push({
    name: 'journal',
    query: {
      ...journalTarget.value,
      teacherId: detail.value.teacher.id,
      from: props.range.from,
      to: props.range.to,
    },
  })
}

const points = computed<TrendPoint[]>(() =>
  trendWeeks.value.map((w) => ({
    label: `${Number(w.weekStart.slice(8, 10))}.${w.weekStart.slice(5, 7)}`,
    value: w.gradedPct,
    pending: w.hasPending,
  })),
)
const chartLabel = computed(() =>
  t('teacherActivity.pane.trendAria', {
    name: detail.value?.teacher.fullName ?? '',
    values: points.value
      .map((p) => `${p.label}: ${p.value === null ? '—' : Math.round(p.value)}%`)
      .join(', '),
  }),
)

const BUCKETS = [
  ['d0', 'd0'],
  ['d1', 'd1'],
  ['d2_3', 'd23'],
  ['d4p', 'd4p'],
] as const
const bucketTotal = computed(() => {
  const b = detail.value?.lateness.buckets
  return b ? b.d0 + b.d1 + b.d2_3 + b.d4p : 0
})
const bucketPct = (n: number) => (bucketTotal.value ? Math.round((n / bucketTotal.value) * 100) : 0)

const excludedDays = computed(() => (detail.value?.days ?? []).filter((d) => d.excluded).length)

const cellTone = (v: number | null) =>
  v === null
    ? 'bg-surface-muted text-fg-muted'
    : v >= props.threshold
      ? 'bg-success-soft text-success'
      : 'bg-danger-soft text-danger'

const LEVEL_TONE = { 1: 'warning', 2: 'warning', 3: 'danger' } as const
const WSTATUS_TONE = { candidate: 'warning', sent: 'primary', dismissed: 'neutral' } as const
</script>

<template>
  <div class="space-y-4" :aria-busy="loading" data-testid="detail-pane">
    <div v-if="error" class="space-y-2" role="alert">
      <p class="text-sm text-danger">{{ error }}</p>
      <BaseButton size="sm" variant="secondary" data-testid="pane-retry" @click="load">
        {{ t('common.retry') }}
      </BaseButton>
    </div>
    <div v-else-if="!detail" class="space-y-3" role="status">
      <span class="sr-only">{{ t('common.loading') }}</span>
      <Skeleton class="h-6 w-2/3" />
      <Skeleton class="h-24" />
      <Skeleton class="h-20" />
    </div>
    <template v-else>
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <h2 class="truncate text-base font-semibold text-fg" data-testid="pane-name">
            {{ detail.teacher.fullName }}
          </h2>
          <p class="text-xs text-fg-muted">
            {{ t('teacherActivity.pane.lastActivity') }}:
            {{ formatLastActivity(detail.lastActivityAt) }}
          </p>
        </div>
        <BaseBadge v-if="status" :tone="STATUS_TONE[status]">
          {{ t(`teacherActivity.group.${status}`) }}
        </BaseBadge>
      </div>

      <section>
        <h3 class="mb-1 text-xs font-semibold uppercase tracking-wide text-fg-muted">
          {{ t('teacherActivity.pane.trend') }}
        </h3>
        <TrendChart
          v-if="points.length"
          :points="points"
          :threshold="threshold"
          :label="chartLabel"
          :threshold-label="t('teacherActivity.pane.threshold', { n: threshold })"
        />
        <p v-else class="text-sm text-fg-muted">{{ t('teacherActivity.pane.noWeeks') }}</p>
        <p v-if="points.some((p) => p.pending)" class="mt-1 text-[11px] text-fg-muted">
          * {{ t('teacherActivity.pane.pendingWeek') }}
        </p>
      </section>

      <section>
        <h3 class="mb-1 text-xs font-semibold uppercase tracking-wide text-fg-muted">
          {{ t('teacherActivity.pane.classSubject') }}
        </h3>
        <ul v-if="detail.classSubjects.length" class="grid gap-1.5 sm:grid-cols-2">
          <li
            v-for="c in detail.classSubjects"
            :key="`${c.classId}-${c.subjectId}`"
            class="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-sm"
            :class="cellTone(c.gradedPct)"
            data-testid="pane-class-subject"
          >
            <span class="min-w-0 truncate">{{ c.className }} · {{ c.subjectName }}</span>
            <span class="font-semibold tabular-nums">{{ pctText(c.gradedPct) }}</span>
          </li>
        </ul>
        <p v-else class="text-sm text-fg-muted">{{ t('teacherActivity.pane.noClassSubject') }}</p>
      </section>

      <section>
        <h3 class="mb-1 text-xs font-semibold uppercase tracking-wide text-fg-muted">
          {{ t('teacherActivity.pane.lateness') }}
          <span class="font-normal normal-case">
            · {{ t('teacherActivity.pane.avg') }}
            {{ lateText(detail.lateness.avgLateDays, t('teacherActivity.unit.day')) }}
          </span>
        </h3>
        <div v-if="bucketTotal" class="space-y-1" data-testid="pane-lateness">
          <div v-for="[key, tk] in BUCKETS" :key="key" class="flex items-center gap-2 text-xs">
            <span class="w-14 shrink-0 text-fg-muted">{{
              t(`teacherActivity.pane.bucket.${tk}`)
            }}</span>
            <div
              class="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted"
              aria-hidden="true"
            >
              <div
                class="h-full rounded-full"
                :class="
                  key === 'd4p' ? 'bg-danger' : key === 'd2_3' ? 'bg-warning' : 'bg-primary-600'
                "
                :style="{ width: `${bucketPct(detail.lateness.buckets[key])}%` }"
              />
            </div>
            <span class="w-14 shrink-0 text-right tabular-nums text-fg">
              {{ detail.lateness.buckets[key] }} · {{ bucketPct(detail.lateness.buckets[key]) }}%
            </span>
          </div>
        </div>
        <p v-else class="text-sm text-fg-muted">{{ t('teacherActivity.pane.noGrades') }}</p>
      </section>

      <p v-if="excludedDays" class="text-xs text-fg-muted" data-testid="pane-excluded">
        {{ t('teacherActivity.pane.excluded', { n: excludedDays }) }}
      </p>

      <section v-if="canManage">
        <h3 class="mb-1 text-xs font-semibold uppercase tracking-wide text-fg-muted">
          {{ t('teacherActivity.pane.warnings') }}
        </h3>
        <ul v-if="warnings.length" class="space-y-1.5" data-testid="pane-warnings">
          <li
            v-for="w in warnings.slice(0, 6)"
            :key="w.id"
            class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-2.5 py-1.5 text-sm"
          >
            <span class="text-fg">{{ weekLabel(w.weekKey) }}</span>
            <span class="flex items-center gap-1.5">
              <BaseBadge :tone="LEVEL_TONE[w.level]">{{
                t('teacherActivity.level', { n: w.level })
              }}</BaseBadge>
              <BaseBadge :tone="WSTATUS_TONE[w.status]">{{
                t(`teacherActivity.wstatus.${w.status}`)
              }}</BaseBadge>
            </span>
          </li>
        </ul>
        <p v-else class="text-sm text-fg-muted">{{ t('teacherActivity.pane.noWarnings') }}</p>
      </section>

      <div class="flex flex-wrap gap-2">
        <BaseButton v-if="journalTarget" size="sm" data-testid="pane-journal" @click="openJournal">
          {{ t('teacherActivity.drawer.openJournal') }}
        </BaseButton>
        <BaseButton
          v-if="canManage"
          variant="secondary"
          size="sm"
          data-testid="pane-add-leave"
          @click="emit('add-leave', detail.teacher.id, detail.teacher.fullName)"
        >
          {{ t('teacherActivity.pane.addLeave') }}
        </BaseButton>
      </div>
    </template>
  </div>
</template>
