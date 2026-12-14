<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { PERIOD_KEYS, type PeriodKey } from '@/utils/teacherActivity'

const props = defineProps<{
  period: PeriodKey
  from: string
  to: string
  /** Ko'rsatiladigan davr tugmalari (standart: hammasi) */
  keys?: readonly PeriodKey[]
}>()
const emit = defineEmits<{
  'update:period': [key: PeriodKey]
  'update:from': [v: string]
  'update:to': [v: string]
}>()
const { t } = useI18n()
const list = computed(() => props.keys ?? PERIOD_KEYS)
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <div
      class="inline-flex rounded-lg border border-border bg-surface p-0.5"
      role="group"
      :aria-label="t('teacherActivity.period.label')"
      data-testid="period-segment"
    >
      <button
        v-for="k in list"
        :key="k"
        type="button"
        class="rounded-md px-3 py-1.5 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
        :class="
          period === k
            ? 'bg-primary-600 text-white'
            : 'text-fg-muted hover:bg-surface-muted hover:text-fg'
        "
        :aria-pressed="period === k"
        :data-testid="`period-${k}`"
        @click="emit('update:period', k)"
      >
        {{ t(`teacherActivity.period.${k}`) }}
      </button>
    </div>
    <template v-if="period === 'custom'">
      <input
        type="date"
        :value="from"
        :max="to || undefined"
        :aria-label="t('teacherActivity.period.from')"
        class="h-9 rounded-lg border border-border bg-surface px-2 text-sm text-fg"
        data-testid="period-from"
        @change="emit('update:from', ($event.target as HTMLInputElement).value)"
      />
      <span class="text-fg-muted" aria-hidden="true">—</span>
      <input
        type="date"
        :value="to"
        :min="from || undefined"
        :aria-label="t('teacherActivity.period.to')"
        class="h-9 rounded-lg border border-border bg-surface px-2 text-sm text-fg"
        data-testid="period-to"
        @change="emit('update:to', ($event.target as HTMLInputElement).value)"
      />
    </template>
  </div>
</template>
