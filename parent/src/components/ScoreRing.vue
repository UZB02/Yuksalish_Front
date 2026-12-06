<script setup lang="ts">
import { computed } from 'vue'

/** Hero ichidagi foiz halqasi (0–100). Markazga slot orqali matn qo'yiladi */
const props = withDefaults(defineProps<{ percent: number; size?: number }>(), { size: 84 })
const R = 42
const C = 2 * Math.PI * R
const dash = computed(() => `${(Math.min(100, Math.max(0, props.percent)) / 100) * C} ${C}`)
</script>

<template>
  <span
    class="relative inline-flex shrink-0 items-center justify-center"
    :style="{ width: `${size}px`, height: `${size}px` }"
  >
    <svg viewBox="0 0 100 100" class="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
      <circle cx="50" cy="50" :r="R" fill="none" stroke-width="8" class="stroke-brand-fg/15" />
      <circle
        cx="50"
        cy="50"
        :r="R"
        fill="none"
        stroke-width="8"
        stroke-linecap="round"
        class="stroke-brand-soft"
        :stroke-dasharray="dash"
      />
    </svg>
    <span class="relative text-center leading-tight"><slot /></span>
  </span>
</template>
