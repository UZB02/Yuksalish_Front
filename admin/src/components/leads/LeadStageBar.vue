<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check } from 'lucide-vue-next'
import { LEAD_BOARD_STAGES } from '@/api/leads.api'
import type { LeadStage } from '@/api/leads.api'

const props = defineProps<{ stage: LeadStage; canManage: boolean; canConvert?: boolean }>()
const emit = defineEmits<{ select: [stage: LeadStage] }>()
const { t } = useI18n()

const currentIndex = computed(() => LEAD_BOARD_STAGES.indexOf(props.stage as never))
</script>

<template>
  <nav :aria-label="t('leads.profile.stageBar')">
    <ol class="flex gap-1.5 overflow-x-auto pb-1" data-testid="stage-bar">
      <li v-for="(s, i) in LEAD_BOARD_STAGES" :key="s" class="min-w-0 flex-1">
        <button
          type="button"
          class="flex h-10 w-full min-w-[7.5rem] items-center justify-center gap-1.5 rounded-lg border px-2 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60"
          :class="
            s === stage
              ? 'border-primary-600 bg-primary-600 text-white'
              : currentIndex > i
                ? 'border-primary-200 bg-primary-50 text-primary-700 hover:bg-primary-100'
                : 'border-border bg-surface text-fg-muted hover:bg-surface-muted'
          "
          :aria-current="s === stage ? 'step' : undefined"
          :disabled="s === 'won' ? !canConvert || s === stage : !canManage || s === stage"
          :title="s === 'won' ? t('leads.profile.wonTitle') : undefined"
          :data-testid="`stage-${s}`"
          @click="emit('select', s)"
        >
          <Check v-if="currentIndex > i" class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span class="truncate">{{ t(`leads.stages.${s}`) }}</span>
        </button>
      </li>
    </ol>
  </nav>
</template>
