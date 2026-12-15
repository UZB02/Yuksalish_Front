<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import type { AdmissionEvent } from '@/api/admissionEvents.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import { EVENT_TONE, evWhen, fillPercent, totalCapacity } from '@/utils/events'

/** Tadbir kartasi (maket 8): sana-vaqt, nom, tur · joy, yozilgan/sig'im progressi, kelganlar */
const props = defineProps<{ event: AdmissionEvent; now: Date }>()
const { t } = useI18n()

const cap = computed(() => totalCapacity(props.event))
const percent = computed(() => fillPercent(props.event))
const overdue = computed(
  () =>
    props.event.status === 'planned' &&
    new Date(props.event.endsAt ?? props.event.startsAt).getTime() < props.now.getTime(),
)
const barTone = computed(() => {
  if (percent.value !== null && percent.value >= 100) return 'bg-danger'
  if (percent.value !== null && percent.value >= 80) return 'bg-warning'
  return 'bg-primary-600'
})
</script>

<template>
  <RouterLink
    :to="{ name: 'admission-event', params: { id: event.id } }"
    class="block rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
    :class="{ 'opacity-70': event.status === 'cancelled' }"
    data-testid="event-card"
  >
    <div class="flex items-start justify-between gap-2">
      <p class="text-[13px] font-semibold text-primary-700" data-testid="event-when">
        {{ evWhen(event.startsAt, event.endsAt) }}
      </p>
      <BaseBadge
        v-if="event.status !== 'planned'"
        :tone="event.status === 'done' ? 'success' : 'neutral'"
      >
        {{ t(`leads.events.status.${event.status}`) }}
      </BaseBadge>
    </div>
    <h3 class="mt-1 text-base font-semibold text-fg">{{ event.title }}</h3>
    <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-fg-muted">
      <BaseBadge :tone="EVENT_TONE[event.type]">{{
        t(`leads.events.types.${event.type}`)
      }}</BaseBadge>
      <span v-if="event.place">{{ event.place }}</span>
    </p>
    <p class="mt-3 text-[13px] text-fg">
      {{ t('leads.events.card.registered') }}
      <b data-testid="event-count">{{
        cap ? `${event.registeredCount} / ${cap}` : event.registeredCount
      }}</b>
      <template v-if="!cap"> · {{ t('leads.events.card.unlimited') }}</template>
      <template v-if="event.attendedCount > 0">
        · {{ t('leads.events.card.attended', { n: event.attendedCount }) }}
      </template>
    </p>
    <div
      v-if="percent !== null"
      class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-muted"
      role="progressbar"
      :aria-valuenow="percent"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-label="t('leads.events.card.registered')"
    >
      <div class="h-full rounded-full" :class="barTone" :style="{ width: `${percent}%` }" />
    </div>
    <p v-if="overdue" class="mt-2 text-[13px] font-medium text-warning" data-testid="event-overdue">
      {{ t('leads.events.card.overdue') }}
    </p>
  </RouterLink>
</template>
