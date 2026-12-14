<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { HeatmapTeacher, HeatmapWeek } from '@/api/teacherActivity.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import {
  cellPct,
  heatBin,
  pctText,
  trendSign,
  weekLabel,
  weekTrend,
  type HeatGroup,
} from '@/utils/teacherActivity'

const props = defineProps<{
  weeks: HeatmapWeek[]
  groups: HeatGroup[]
  threshold: number
}>()
const emit = defineEmits<{ select: [teacherId: string, weekStart: string | null] }>()
const { t } = useI18n()

/** Rang shkalasi: faqat tokenlar; foiz matni ham ko'rinadi (rang yagona belgi emas) */
const BIN_CLASS = [
  'bg-danger/50',
  'bg-danger/25',
  'bg-warning/30',
  'bg-success/30',
  'bg-success/55',
]
const NIL_STYLE = {
  background:
    'repeating-linear-gradient(45deg, rgb(var(--surface-muted)) 0 4px, rgb(var(--border)) 4px 8px)',
}
const GROUP_TONE = {
  unused: 'neutral',
  low: 'danger',
  mid: 'warning',
  good: 'success',
  lowData: 'neutral',
  nott: 'warning',
} as const

const hasPendingWeek = computed(() => props.weeks.some((w) => w.hasPending))
const colCount = computed(() => props.weeks.length + 2)
const headLabel = (w: HeatmapWeek) =>
  `${Number(w.weekStart.slice(8, 10))}.${w.weekStart.slice(5, 7)}${w.hasPending ? '*' : ''}`

const cellAria = (tc: HeatmapTeacher, i: number) => {
  const c = tc.weeks[i]
  const p = cellPct(c)
  return t('teacherActivity.weeks.cellAria', {
    name: tc.fullName,
    week: weekLabel(props.weeks[i]!.weekStart),
    value: p === null ? t('teacherActivity.weeks.noLessons') : pctText(p),
  })
}
const trendText = (d: number | null) => {
  if (d === null) return '—'
  const s = trendSign(d)
  return `${s === 'up' ? '▲' : s === 'down' ? '▼' : '■'} ${Math.abs(Math.round(d))}`
}
const trendTone = (d: number | null) => {
  if (d === null) return 'text-fg-muted'
  const s = trendSign(d)
  return s === 'up' ? 'text-success' : s === 'down' ? 'text-danger' : 'text-fg-muted'
}
const trendAria = (d: number | null) => {
  if (d === null) return '—'
  const s = trendSign(d)
  return `${t(`teacherActivity.weeks.trend${s === 'up' ? 'Up' : s === 'down' ? 'Down' : 'Flat'}`)}: ${Math.abs(Math.round(d))}`
}
</script>

<template>
  <div>
    <div
      class="mb-2 flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-xs text-fg-muted"
      role="group"
      :aria-label="t('teacherActivity.weeks.legend')"
      data-testid="heat-legend"
    >
      <span>{{ t('teacherActivity.weeks.scaleFrom') }}</span>
      <span
        v-for="(c, i) in BIN_CLASS"
        :key="i"
        class="inline-block h-3 w-7 rounded-sm"
        :class="c"
        aria-hidden="true"
      />
      <span>{{ t('teacherActivity.weeks.scaleTo') }}</span>
      <span class="ml-2 inline-block h-3 w-7 rounded-sm border border-border" :style="NIL_STYLE" />
      <span>{{ t('teacherActivity.weeks.noLessons') }}</span>
    </div>

    <div class="overflow-x-auto rounded-xl border border-border bg-surface shadow-card">
      <table class="w-full border-separate border-spacing-0 text-sm" data-testid="heat-table">
        <caption class="sr-only">
          {{
            t('teacherActivity.weeks.caption')
          }}
        </caption>
        <thead>
          <tr class="text-xs text-fg-muted">
            <th
              scope="col"
              class="sticky left-0 z-10 w-56 min-w-56 bg-surface px-3 py-2 text-left font-medium"
            >
              {{ t('teacherActivity.col.teacher') }}
            </th>
            <th
              v-for="w in weeks"
              :key="w.weekStart"
              scope="col"
              class="px-1 py-2 text-center font-medium tabular-nums"
              :class="w.hasPending ? 'opacity-70' : ''"
              :title="weekLabel(w.weekStart) + (w.hasPending ? ' *' : '')"
            >
              {{ headLabel(w) }}
            </th>
            <th scope="col" class="px-3 py-2 text-center font-medium">
              {{ t('teacherActivity.weeks.trend') }}
            </th>
          </tr>
        </thead>
        <tbody v-for="g in groups" :key="g.group" :data-testid="`heat-group-${g.group}`">
          <tr>
            <th
              scope="rowgroup"
              :colspan="colCount"
              class="sticky left-0 bg-surface px-3 pb-1.5 pt-4 text-left text-xs font-semibold uppercase tracking-wide text-fg-muted"
              data-testid="heat-group-title"
            >
              <span class="inline-flex items-center gap-2">
                <BaseBadge :tone="GROUP_TONE[g.group]">{{
                  t(`teacherActivity.group.${g.group}`)
                }}</BaseBadge>
                {{ g.teachers.length }}
              </span>
            </th>
          </tr>
          <tr v-for="tc in g.teachers" :key="tc.id" :data-testid="`heat-row-${tc.id}`">
            <th
              scope="row"
              class="sticky left-0 z-10 w-56 min-w-56 bg-surface px-3 py-1 text-left font-normal"
            >
              <button
                type="button"
                class="block w-full rounded text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
                :aria-label="t('teacherActivity.openTeacher', { name: tc.fullName })"
                aria-haspopup="dialog"
                @click="emit('select', tc.id, null)"
              >
                <span class="flex items-center gap-2">
                  <span class="truncate font-medium text-fg">{{ tc.fullName }}</span>
                  <BaseBadge v-if="!tc.isActive">{{ t('common.inactive') }}</BaseBadge>
                </span>
                <span v-if="tc.subjects.length" class="block truncate text-xs text-fg-muted">{{
                  tc.subjects.join(' · ')
                }}</span>
              </button>
            </th>
            <td v-for="(w, i) in weeks" :key="w.weekStart" class="px-0.5 py-0.5">
              <button
                v-if="cellPct(tc.weeks[i]) !== null"
                type="button"
                class="h-9 w-full min-w-14 rounded-md text-xs font-semibold tabular-nums text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
                :class="[
                  BIN_CLASS[heatBin(cellPct(tc.weeks[i]) ?? 0, threshold)],
                  w.hasPending ? 'opacity-60' : '',
                ]"
                :aria-label="cellAria(tc, i)"
                :data-testid="`heat-cell-${tc.id}-${i}`"
                @click="emit('select', tc.id, w.weekStart)"
              >
                {{ pctText(cellPct(tc.weeks[i])) }}
              </button>
              <button
                v-else
                type="button"
                class="h-9 w-full min-w-14 rounded-md border border-border text-xs text-fg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
                :style="NIL_STYLE"
                :aria-label="cellAria(tc, i)"
                :title="t('teacherActivity.weeks.noLessons')"
                :data-testid="`heat-nil-${tc.id}-${i}`"
                @click="emit('select', tc.id, w.weekStart)"
              >
                —
              </button>
            </td>
            <td
              class="whitespace-nowrap px-3 text-center text-xs font-bold tabular-nums"
              :class="trendTone(weekTrend(tc.weeks))"
              :aria-label="trendAria(weekTrend(tc.weeks))"
              data-testid="heat-trend"
            >
              {{ trendText(weekTrend(tc.weeks)) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="hasPendingWeek" class="mt-2 text-xs text-fg-muted" data-testid="heat-pending-note">
      {{ t('teacherActivity.weeks.pendingNote') }}
    </p>
    <p class="mt-1 text-xs text-fg-muted">{{ t('teacherActivity.weeks.hint') }}</p>
  </div>
</template>
