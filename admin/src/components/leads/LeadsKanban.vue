<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { VueDraggable } from 'vue-draggable-plus'
import type { BoardCard, LeadStage } from '@/api/leads.api'
import { LEAD_BOARD_STAGES } from '@/api/leads.api'
import type { BoardColumns } from '@/composables/useLeadsBoard'
import Skeleton from '@/components/ui/Skeleton.vue'
import LeadCard from './LeadCard.vue'

const props = defineProps<{
  columns: BoardColumns
  /** Har bosqichda ko'rinadigan kartalar ("faqat muddati o'tgan" filtri qo'llangan) */
  visible: Record<LeadStage, BoardCard[]>
  lostReasons: { reason: string; count: number }[]
  lostCount: number
  canManage: boolean
  canConvert?: boolean
  loading: boolean
  now: Date
}>()
const emit = defineEmits<{
  drop: [id: string, from: LeadStage, to: LeadStage]
  open: [id: string]
  reject: [card: BoardCard]
  convert: [card: BoardCard]
  'add-task': [card: BoardCard]
  'show-stage': [stage: LeadStage]
}>()

const { t } = useI18n()

/** Sortable hodisasidan faqat kerakli maydonlar */
interface DropEvent {
  item?: HTMLElement
  from?: HTMLElement
}

function onAdd(to: LeadStage, evt: DropEvent) {
  const id = evt.item?.dataset.id
  const from = evt.from?.dataset.stage as LeadStage | undefined
  if (id && from) emit('drop', id, from, to)
}

const isEmpty = computed(
  () => !props.loading && LEAD_BOARD_STAGES.every((s) => props.columns[s].count === 0),
)
</script>

<template>
  <div>
    <div
      class="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0"
      data-testid="kanban"
      role="group"
      :aria-label="t('leads.board.label')"
    >
      <section
        v-for="stage in LEAD_BOARD_STAGES"
        :key="stage"
        class="flex max-h-[68vh] w-[17.5rem] shrink-0 snap-start flex-col rounded-xl border border-border bg-surface-muted/60 has-[.lead-ghost]:border-primary-500 has-[.lead-ghost]:ring-2 has-[.lead-ghost]:ring-primary-500/40"
        :aria-label="t(`leads.stages.${stage}`)"
        :data-testid="`col-${stage}`"
      >
        <header class="flex items-center justify-between px-3 py-2.5">
          <h3 class="text-sm font-semibold text-fg">{{ t(`leads.stages.${stage}`) }}</h3>
          <span
            class="rounded-full bg-surface px-2 py-0.5 text-[13px] font-medium text-fg-muted"
            :data-testid="`count-${stage}`"
            >{{ columns[stage].count }}</span
          >
        </header>
        <div v-if="loading" class="space-y-2 px-2 pb-2">
          <Skeleton class="h-20 w-full" />
          <Skeleton class="h-20 w-full" />
        </div>
        <VueDraggable
          v-else
          :model-value="visible[stage]"
          group="leads"
          :disabled="!canManage"
          :sort="false"
          :animation="150"
          :delay="200"
          :delay-on-touch-only="true"
          :touch-start-threshold="6"
          draggable=".lead-card:not([data-locked])"
          ghost-class="lead-ghost"
          drag-class="lead-drag"
          :data-stage="stage"
          class="min-h-24 flex-1 space-y-2 overflow-y-auto overscroll-contain px-2 pb-2"
          role="list"
          @add="(e: DropEvent) => onAdd(stage, e)"
        >
          <LeadCard
            v-for="c in visible[stage]"
            :key="c.id"
            :card="c"
            :can-manage="canManage"
            :can-convert="canConvert"
            :now="now"
            role="listitem"
            @open="(id) => emit('open', id)"
            @move="(card, to) => emit('drop', card.id, card.stage, to)"
            @reject="(card) => emit('reject', card)"
            @convert="(card) => emit('convert', card)"
            @add-task="(card) => emit('add-task', card)"
          />
        </VueDraggable>
        <button
          v-if="!loading && columns[stage].hasMore"
          type="button"
          class="mx-2 mb-2 rounded-lg px-2 py-1.5 text-left text-[13px] text-primary-700 hover:bg-surface"
          @click="emit('show-stage', stage)"
        >
          {{ t('leads.board.more', { n: columns[stage].count - columns[stage].cards.length }) }}
        </button>
      </section>
    </div>

    <p v-if="isEmpty" class="py-6 text-center text-sm text-fg-muted">
      {{ t('leads.board.empty') }}
    </p>

    <!-- "Rad etildi": pastdagi qator, ham tashlash maydoni (sabab oynasi ochiladi) -->
    <VueDraggable
      :model-value="[]"
      group="leads"
      :disabled="!canManage"
      :sort="false"
      draggable=".never"
      ghost-class="lead-ghost"
      data-stage="lost"
      class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-dashed border-border bg-surface px-4 py-3 text-sm"
      data-testid="lost-bar"
      @add="(e: DropEvent) => onAdd('lost', e)"
    >
      <span class="font-semibold text-fg">{{ t('leads.stages.lost') }}: {{ lostCount }}</span>
      <span
        v-for="r in lostReasons"
        :key="r.reason"
        class="text-[13px] text-fg-muted"
        data-testid="lost-reason"
      >
        {{ r.reason || t('leads.board.noReason') }}
        <b class="font-semibold text-fg">{{ r.count }}</b>
      </span>
      <button
        type="button"
        class="ml-auto text-[13px] font-medium text-primary-700 hover:underline"
        data-testid="lost-show"
        @click="emit('show-stage', 'lost')"
      >
        {{ t('leads.board.showLost') }}
      </button>
      <span v-if="canManage" class="basis-full text-[13px] text-fg-muted">
        {{ t('leads.board.dropHint') }}
      </span>
    </VueDraggable>
  </div>
</template>

<style scoped>
.lead-ghost {
  opacity: 0.4;
}
</style>
