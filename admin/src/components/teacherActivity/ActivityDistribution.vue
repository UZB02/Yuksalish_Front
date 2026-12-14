<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  BUCKET_ORDER,
  GROUP_ORDER,
  pctText,
  type ActivityBucket,
  type ActivityGroup,
} from '@/utils/teacherActivity'

const props = defineProps<{
  overall: number | null
  /** Oldingi davrga farq (punkt); null = taqqoslab bo'lmaydi */
  delta: number | null
  rangeText: string
  counts: Record<ActivityBucket, number>
  threshold: number
  /** Tanlangan guruh (jadval filtri) */
  selected: ActivityBucket | null
}>()
const emit = defineEmits<{ select: [group: ActivityBucket] }>()
const { t } = useI18n()

const TONE: Record<ActivityGroup, string> = {
  unused: 'bg-fg-muted',
  low: 'bg-danger',
  mid: 'bg-warning',
  good: 'bg-success',
}
const active = computed(() => BUCKET_ORDER.reduce((a, g) => a + props.counts[g], 0))
const hint = (g: ActivityBucket) =>
  t(`teacherActivity.groupHint.${g}`, { max: props.threshold - 1, min: props.threshold })
const name = (g: ActivityBucket) => t(`teacherActivity.group.${g}`)
const segs = computed(() => GROUP_ORDER.filter((g) => props.counts[g] > 0))
const dim = (g: ActivityBucket) => props.selected !== null && props.selected !== g
</script>

<template>
  <section
    class="grid gap-5 rounded-xl border border-border bg-surface p-4 shadow-card md:grid-cols-[13rem_minmax(0,1fr)] md:items-center md:p-5"
    :aria-label="t('teacherActivity.dist.label')"
    data-testid="activity-dist"
  >
    <div>
      <p class="text-xs text-fg-muted">{{ t('teacherActivity.metric.name') }}</p>
      <p class="mt-1 text-4xl font-bold tabular-nums leading-none text-fg" data-testid="kpi-graded">
        {{ pctText(overall) }}
      </p>
      <p
        v-if="delta !== null"
        class="mt-1.5 text-xs"
        :class="delta > 0 ? 'text-success' : delta < 0 ? 'text-danger' : 'text-fg-muted'"
        data-testid="kpi-delta"
      >
        <template v-if="delta === 0">{{ t('teacherActivity.dist.noChange') }}</template>
        <template v-else>
          {{ delta > 0 ? '▲' : '▼' }} {{ t('teacherActivity.dist.points', { n: Math.abs(delta) }) }}
          {{ t('teacherActivity.dist.vsPrev') }}
        </template>
      </p>
      <p class="mt-1.5 text-xs text-fg-muted">
        {{ rangeText }} · {{ t('teacherActivity.dist.active', { n: active }) }}
      </p>
    </div>

    <div class="min-w-0">
      <div
        v-if="segs.length"
        class="flex h-9 gap-0.5 overflow-hidden rounded-lg"
        data-testid="dist-bar"
      >
        <button
          v-for="g in segs"
          :key="g"
          type="button"
          class="flex min-w-6 items-center justify-center text-sm font-bold text-surface transition-[filter,opacity] hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-600"
          :class="[TONE[g as ActivityGroup], dim(g) ? 'opacity-40' : '']"
          :style="{ flex: counts[g] }"
          :aria-pressed="selected === g"
          :aria-label="t('teacherActivity.dist.segment', { name: name(g), n: counts[g] })"
          :title="`${name(g)}: ${counts[g]}`"
          :data-testid="`dist-seg-${g}`"
          @click="emit('select', g)"
        >
          {{ counts[g] }}
        </button>
      </div>
      <div v-else class="h-9 rounded-lg bg-surface-muted" aria-hidden="true" />

      <ul class="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm" data-testid="dist-legend">
        <li v-for="g in GROUP_ORDER" :key="g">
          <button
            type="button"
            class="flex items-center gap-2 rounded text-left text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
            :class="dim(g) ? 'opacity-45' : ''"
            :aria-pressed="selected === g"
            :data-testid="`dist-leg-${g}`"
            @click="emit('select', g)"
          >
            <span
              class="h-2.5 w-2.5 rounded-sm"
              :class="TONE[g as ActivityGroup]"
              aria-hidden="true"
            />
            <b>{{ name(g) }} {{ counts[g] }}</b>
            <span class="text-xs text-fg-muted">{{ hint(g) }}</span>
          </button>
        </li>
      </ul>

      <p class="mt-3 flex flex-wrap items-center gap-2 text-xs text-fg-muted">
        <span>{{ t('teacherActivity.dist.outside') }}:</span>
        <button
          v-for="g in ['lowData', 'nott'] as const"
          :key="g"
          type="button"
          class="rounded-full border px-2.5 py-0.5 font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
          :class="
            selected === g
              ? 'border-primary-600 bg-primary-50 text-primary-700'
              : 'border-border hover:bg-surface-muted'
          "
          :aria-pressed="selected === g"
          :data-testid="`dist-extra-${g}`"
          @click="emit('select', g)"
        >
          {{ name(g) }} {{ counts[g] }}
        </button>
      </p>
    </div>
  </section>
</template>
