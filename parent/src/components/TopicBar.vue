<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { fmtPercent } from '@/lib/ui'

const props = defineProps<{
  name: string
  correct: number
  total: number
  percent: number | null
  /** 60% dan past mavzuga "E'tibor" belgisi */
  flag?: boolean
  note?: string
}>()
const { t } = useI18n()

const color = computed(() => {
  if (props.percent == null) return ''
  return props.percent < 60 ? 'bg-bad' : props.percent < 80 ? 'bg-warn' : 'bg-ok'
})
</script>

<template>
  <div data-testid="topic">
    <div class="flex items-baseline justify-between gap-2 text-sm">
      <span class="min-w-0 [overflow-wrap:anywhere]">
        {{ name }}
        <span
          v-if="flag && percent != null && percent < 60"
          class="ml-1 inline-block rounded-full bg-bad/15 px-2 text-xs font-semibold text-bad"
          >{{ t('exams.topics.flag') }}</span
        >
      </span>
      <span class="shrink-0 font-bold tabular-nums">
        {{ correct }}/{{ total }}
        <span v-if="percent != null" class="text-xs font-normal text-fg-soft">{{
          fmtPercent(percent)
        }}</span>
      </span>
    </div>
    <!-- chiziq bezak: qiymatlar yuqorida matn bilan berilgan -->
    <div
      v-if="percent != null"
      class="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"
      aria-hidden="true"
    >
      <div class="h-full rounded-full" :class="color" :style="{ width: `${percent}%` }" />
    </div>
    <p v-else class="text-xs text-fg-soft">{{ t('exams.topics.few') }}</p>
    <p v-if="note" class="mt-0.5 text-xs text-fg-soft">{{ note }}</p>
  </div>
</template>
