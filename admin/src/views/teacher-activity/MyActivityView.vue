<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { teacherActivityApi, type ActivityTeacherDetail } from '@/api/teacherActivity.api'
import PeriodControls from '@/components/teacherActivity/PeriodControls.vue'
import TrendChart, { type TrendPoint } from '@/components/teacherActivity/TrendChart.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useActivityPeriod } from '@/composables/useActivityPeriod'
import { useActivitySettings } from '@/composables/useActivitySettings'
import { useMyActivityStore } from '@/stores/myActivity'
import { formatDayTimeTashkent } from '@/utils/financeFormat'
import {
  activityErrorMessage,
  dayMonth,
  lateText,
  pctText,
  rangeLabel,
  weekLabel,
} from '@/utils/teacherActivity'
import { addDaysIso, mondayOf } from '@/utils/timetable'

/**
 * "Mening faolligim": o'qituvchi faqat o'zining raqamlarini ko'radi. Boshqa o'qituvchilar va
 * reyting o'rni YO'Q (server ham faqat `/me` ni beradi).
 */
const { t } = useI18n()
const store = useMyActivityStore()
const settings = useActivitySettings()

const data = ref<ActivityTeacherDetail | null>(null)
const trend = ref<ActivityTeacherDetail | null>(null)
const loading = ref(false)
const error = ref('')
/** Ochilganda o'qilmagan edi: "Yangi" belgisi (seen belgilangandan keyin ham ko'rinib turadi) */
const freshIds = ref<Set<string>>(new Set())
let seq = 0

async function load() {
  const cur = ++seq
  loading.value = true
  error.value = ''
  const trendFrom = addDaysIso(mondayOf(today), -7 * 7)
  try {
    const [d, tr] = await Promise.all([
      teacherActivityApi.me(range.value),
      teacherActivityApi.me({ from: trendFrom, to: addDaysIso(today, -1) }).catch(() => null),
    ])
    if (cur !== seq) return
    data.value = d
    trend.value = tr
  } catch (e) {
    if (cur !== seq) return
    error.value = activityErrorMessage(e, t)
    data.value = null
  } finally {
    if (cur === seq) loading.value = false
  }
}

const { today, period, from, to, range, setPeriod, setFrom, setTo } = useActivityPeriod(
  'lastWeek',
  () => void load(),
)

async function loadWarnings() {
  try {
    await store.load()
    freshIds.value = new Set(store.unseen.map((w) => w.id))
    await store.markAllSeen()
  } catch {
    // ogohlantirishlar bo'limi bo'sh ko'rinadi
  }
}

onMounted(() => {
  void load()
  void loadWarnings()
  void settings.load()
})

const s = computed(() => data.value?.summary ?? null)
const points = computed<TrendPoint[]>(() =>
  (trend.value?.weeks ?? []).map((w) => ({
    label: `${Number(w.weekStart.slice(8, 10))}.${w.weekStart.slice(5, 7)}`,
    value: w.gradedPct,
    pending: w.hasPending,
  })),
)
const chartLabel = computed(() =>
  t('teacherActivity.mine.trendAria', {
    values: points.value
      .map((p) => `${p.label}: ${p.value === null ? '—' : Math.round(p.value)}%`)
      .join(', '),
  }),
)
const lessonMode = computed(() => data.value?.mode === 'lesson')

/** Baho qo'yilmagan darslar bor kunlar (yakunlangan, istisnosiz), eng yangisi birinchi */
const ungraded = computed(() =>
  (data.value?.days ?? [])
    .filter((d) => !d.pending && !d.excluded && d.planned > d.graded)
    .sort((a, b) => b.date.localeCompare(a.date)),
)
const ungradedClasses = computed(() =>
  (data.value?.classSubjects ?? []).filter((c) => c.planned > c.graded),
)
const journalDay = (date: string) => ({ name: 'journal', query: { from: date, to: date } })
const journalClass = (classId: string, subjectId: string) => ({
  name: 'journal',
  query: { classId, subjectId, from: from.value, to: to.value },
})
const LEVEL_TONE = { 1: 'warning', 2: 'warning', 3: 'danger' } as const
</script>

<template>
  <div>
    <PageHeader
      :title="t('teacherActivity.mine.title')"
      :description="t('teacherActivity.metric.hint')"
    />

    <div class="mb-4">
      <PeriodControls
        :period="period"
        :from="from"
        :to="to"
        :keys="['thisWeek', 'lastWeek', 'month']"
        @update:period="setPeriod"
        @update:from="setFrom"
        @update:to="setTo"
      />
    </div>

    <EmptyState v-if="error" :title="t('teacherActivity.loadFailed')" :description="error">
      <BaseButton data-testid="mine-retry" @click="load">{{ t('common.retry') }}</BaseButton>
    </EmptyState>

    <div v-else-if="!data || !s" class="space-y-4" role="status" data-testid="mine-skeleton">
      <span class="sr-only">{{ t('common.loading') }}</span>
      <div class="grid gap-3 sm:grid-cols-3"><Skeleton v-for="i in 3" :key="i" class="h-24" /></div>
      <Skeleton class="h-40" />
    </div>

    <div v-else class="space-y-4" :class="loading ? 'opacity-60' : ''" :aria-busy="loading">
      <p class="text-sm text-fg-muted">{{ rangeLabel(data.from, data.to) }}</p>

      <p
        v-if="s.noTimetable"
        class="rounded-lg border border-border bg-surface-muted px-3 py-2 text-sm text-fg-muted"
        data-testid="mine-no-timetable"
      >
        {{ t('teacherActivity.mine.noTimetable') }}
      </p>

      <div class="grid gap-3 sm:grid-cols-3" data-testid="mine-kpis">
        <div class="rounded-xl border border-border bg-surface p-4 shadow-card">
          <p class="text-xs text-fg-muted">{{ t('teacherActivity.metric.name') }}</p>
          <p class="mt-1 text-3xl font-bold tabular-nums text-fg" data-testid="mine-graded">
            {{ s.noTimetable ? '—' : pctText(s.gradedPct) }}
          </p>
          <p class="mt-0.5 text-xs text-fg-muted">
            {{
              s.noTimetable
                ? ''
                : t('teacherActivity.mine.ofLessons', { graded: s.graded, planned: s.planned })
            }}
          </p>
        </div>
        <div class="rounded-xl border border-border bg-surface p-4 shadow-card">
          <p class="text-xs text-fg-muted">{{ t('teacherActivity.kpi.attendance') }}</p>
          <p class="mt-1 text-3xl font-bold tabular-nums text-fg" data-testid="mine-attendance">
            {{ lessonMode && !s.noTimetable ? pctText(s.attendedPct) : '—' }}
          </p>
          <p class="mt-0.5 text-xs text-fg-muted">
            {{
              lessonMode ? t('teacherActivity.kpi.lessonMode') : t('teacherActivity.kpi.dailyMode')
            }}
          </p>
        </div>
        <div class="rounded-xl border border-border bg-surface p-4 shadow-card">
          <p class="text-xs text-fg-muted">{{ t('teacherActivity.col.activeDays') }}</p>
          <p class="mt-1 text-3xl font-bold tabular-nums text-fg" data-testid="mine-active">
            {{ s.activeDays }}
          </p>
          <p class="mt-0.5 text-xs text-fg-muted">
            {{
              t('teacherActivity.pane.avgLateLine', {
                value: lateText(s.avgLateDays, t('teacherActivity.unit.day')),
              })
            }}
          </p>
        </div>
      </div>

      <section class="rounded-xl border border-border bg-surface p-4 shadow-card">
        <h2 class="mb-2 text-sm font-semibold text-fg">{{ t('teacherActivity.mine.trend') }}</h2>
        <TrendChart
          v-if="points.length"
          :points="points"
          :threshold="settings.enabled.value === null ? null : settings.minGradedPct.value"
          :label="chartLabel"
          :threshold-label="t('teacherActivity.pane.threshold', { n: settings.minGradedPct.value })"
        />
        <p v-else class="text-sm text-fg-muted">{{ t('teacherActivity.pane.noWeeks') }}</p>
      </section>

      <section
        class="rounded-xl border border-border bg-surface p-4 shadow-card"
        data-testid="mine-ungraded"
      >
        <h2 class="mb-1 text-sm font-semibold text-fg">{{ t('teacherActivity.mine.ungraded') }}</h2>
        <p class="mb-3 text-xs text-fg-muted">{{ t('teacherActivity.mine.ungradedHint') }}</p>
        <ul v-if="ungraded.length" class="divide-y divide-border">
          <li
            v-for="d in ungraded"
            :key="d.date"
            class="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
          >
            <span class="text-fg">
              {{ dayMonth(d.date) }}
              <span class="text-fg-muted"
                >·
                {{
                  t('teacherActivity.mine.dayGap', {
                    missing: d.planned - d.graded,
                    planned: d.planned,
                  })
                }}</span
              >
            </span>
            <RouterLink
              :to="journalDay(d.date)"
              class="rounded text-primary-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
              :data-testid="`ungraded-${d.date}`"
            >
              {{ t('teacherActivity.mine.openJournal') }}
            </RouterLink>
          </li>
        </ul>
        <p v-else class="text-sm text-success" data-testid="mine-ungraded-empty">
          {{ t('teacherActivity.mine.allGraded') }}
        </p>
        <div v-if="ungradedClasses.length" class="mt-3 flex flex-wrap gap-2">
          <RouterLink
            v-for="c in ungradedClasses"
            :key="`${c.classId}-${c.subjectId}`"
            :to="journalClass(c.classId, c.subjectId)"
            class="rounded-full border border-border px-3 py-1 text-xs text-fg hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
          >
            {{ c.className }} · {{ c.subjectName }} — {{ c.graded }}/{{ c.planned }}
          </RouterLink>
        </div>
      </section>

      <section
        class="rounded-xl border border-border bg-surface p-4 shadow-card"
        data-testid="mine-warnings"
      >
        <h2 class="mb-2 text-sm font-semibold text-fg">{{ t('teacherActivity.mine.warnings') }}</h2>
        <ul v-if="store.warnings.length" class="space-y-2">
          <li
            v-for="w in store.warnings"
            :key="w.id"
            class="rounded-lg border border-border px-3 py-2 text-sm"
            :data-testid="`mine-warning-${w.id}`"
          >
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-medium text-fg">{{ weekLabel(w.weekKey) }}</span>
              <BaseBadge :tone="LEVEL_TONE[w.level]">{{
                t('teacherActivity.level', { n: w.level })
              }}</BaseBadge>
              <BaseBadge v-if="freshIds.has(w.id)" tone="primary">{{
                t('teacherActivity.mine.new')
              }}</BaseBadge>
              <span v-if="w.sentAt" class="ml-auto text-xs text-fg-muted">{{
                formatDayTimeTashkent(w.sentAt)
              }}</span>
            </div>
            <p class="mt-1 text-fg-muted">
              {{
                t('teacherActivity.mine.warningText', {
                  graded: w.metrics.graded,
                  planned: w.metrics.planned,
                })
              }}
            </p>
          </li>
        </ul>
        <p v-else class="text-sm text-fg-muted" data-testid="mine-warnings-empty">
          {{ t('teacherActivity.mine.noWarnings') }}
        </p>
      </section>
    </div>
  </div>
</template>
