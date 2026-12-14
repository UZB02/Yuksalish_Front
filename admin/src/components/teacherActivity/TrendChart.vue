<script setup lang="ts">
import { computed } from 'vue'

export interface TrendPoint {
  label: string
  /** 0..100; null = ma'lumot yo'q (chiziq uziladi) */
  value: number | null
  /** hali yakunlanmagan davr: bo'sh doira */
  pending?: boolean
}

const props = defineProps<{
  points: TrendPoint[]
  /** Chegara chizig'i (%), masalan 70 */
  threshold?: number | null
  label: string
  thresholdLabel?: string
}>()

const W = 330
const H = 90
const PAD_X = 8
const PAD_T = 6
const PAD_B = 6
const innerH = H - PAD_T - PAD_B

const x = (i: number) =>
  props.points.length <= 1 ? W / 2 : PAD_X + (i * (W - PAD_X * 2)) / (props.points.length - 1)
const y = (v: number) => PAD_T + innerH - (Math.max(0, Math.min(100, v)) / 100) * innerH

/** Uzilgan chiziq: null qiymatlar bo'lakka ajratadi */
const segments = computed(() => {
  const out: string[][] = []
  let cur: string[] = []
  props.points.forEach((p, i) => {
    if (p.value === null) {
      if (cur.length) out.push(cur)
      cur = []
    } else cur.push(`${x(i).toFixed(1)},${y(p.value).toFixed(1)}`)
  })
  if (cur.length) out.push(cur)
  return out
})
const dots = computed(() =>
  props.points
    .map((p, i) => ({ ...p, cx: x(i), cy: p.value === null ? 0 : y(p.value), i }))
    .filter((p) => p.value !== null),
)
const thresholdY = computed(() =>
  props.threshold === null || props.threshold === undefined ? null : y(props.threshold),
)
</script>

<template>
  <div data-testid="trend-chart">
    <svg
      :viewBox="`0 0 ${W} ${H}`"
      class="h-24 w-full text-primary-600"
      role="img"
      :aria-label="label"
      preserveAspectRatio="none"
    >
      <title>{{ label }}</title>
      <line
        v-for="g in [0, 50, 100]"
        :key="g"
        :x1="0"
        :x2="W"
        :y1="y(g)"
        :y2="y(g)"
        class="stroke-border"
        stroke-width="1"
        vector-effect="non-scaling-stroke"
      />
      <line
        v-if="thresholdY !== null"
        :x1="0"
        :x2="W"
        :y1="thresholdY"
        :y2="thresholdY"
        class="stroke-warning"
        stroke-width="1.5"
        stroke-dasharray="4 3"
        vector-effect="non-scaling-stroke"
        data-testid="trend-threshold"
      />
      <polyline
        v-for="(seg, i) in segments"
        :key="i"
        :points="seg.join(' ')"
        fill="none"
        class="stroke-primary-600"
        stroke-width="2"
        stroke-linejoin="round"
        stroke-linecap="round"
        vector-effect="non-scaling-stroke"
      />
    </svg>
    <!-- Nuqtalar SVG tashqarida: preserveAspectRatio=none doirani cho'zib yubormasligi uchun -->
    <ul class="mt-1 flex justify-between gap-1 text-[11px] tabular-nums text-fg-muted">
      <li
        v-for="d in dots"
        :key="d.i"
        class="flex min-w-0 flex-1 flex-col items-center"
        :data-testid="`trend-point-${d.i}`"
      >
        <span
          class="font-medium"
          :class="
            d.pending ? 'text-fg-muted' : d.value! >= (threshold ?? 0) ? 'text-fg' : 'text-danger'
          "
        >
          {{ Math.round(d.value!) }}%<span v-if="d.pending" aria-hidden="true">*</span>
        </span>
        <span class="truncate">{{ d.label }}</span>
      </li>
    </ul>
    <p
      v-if="threshold !== null && threshold !== undefined && thresholdLabel"
      class="mt-1 text-[11px] text-fg-muted"
    >
      <span
        class="mr-1 inline-block h-0.5 w-4 border-t-2 border-dashed border-warning align-middle"
        aria-hidden="true"
      />{{ thresholdLabel }}
    </p>
  </div>
</template>
