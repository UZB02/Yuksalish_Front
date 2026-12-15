<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import type { RegStatus } from '@/api/admissionEvents.api'
import type { LeadEventItem } from '@/api/leads.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { evDateTime, evTime, REG_TONE } from '@/utils/events'

/** Lid profilidagi "Tadbirlar" bloki: yozilishlar (tadbirga havola, vaqt, slot, holat) va "Tadbirga yozish" */
defineProps<{ events: LeadEventItem[]; canManage: boolean; closed: boolean }>()
const emit = defineEmits<{ register: [] }>()
const { t } = useI18n()

/** Tadbir bekor qilingan bo'lsa yozilish holati o'rniga shu ko'rsatiladi */
const shown = (e: LeadEventItem): RegStatus | 'event_cancelled' =>
  e.eventStatus === 'cancelled' ? 'event_cancelled' : (e.status as RegStatus)
</script>

<template>
  <section class="rounded-xl border border-border bg-surface p-4" data-testid="events-card">
    <h2 class="mb-2 text-sm font-semibold text-fg">{{ t('leads.events.profile.title') }}</h2>
    <ul v-if="events.length" class="space-y-2.5">
      <li v-for="e in events" :key="e.registrationId" class="text-sm" data-testid="lead-event">
        <div class="flex items-start justify-between gap-2">
          <RouterLink
            :to="{ name: 'admission-event', params: { id: e.eventId } }"
            class="min-w-0 font-medium text-primary-700 hover:underline"
            >{{ e.title }}</RouterLink
          >
          <BaseBadge
            :tone="shown(e) === 'event_cancelled' ? 'neutral' : REG_TONE[shown(e) as RegStatus]"
            data-testid="lead-event-status"
            >{{
              shown(e) === 'event_cancelled'
                ? t('leads.events.status.cancelled')
                : t(`leads.events.regStatus.${e.status}`)
            }}</BaseBadge
          >
        </div>
        <p class="text-[13px] text-fg-muted">
          {{ t(`leads.events.types.${e.type}`) }} · {{ evDateTime(e.startsAt) }}
          <template v-if="e.slotAt">
            · {{ t('leads.events.regs.slot') }} {{ evTime(e.slotAt) }}</template
          >
          <template v-if="e.place"> · {{ e.place }}</template>
        </p>
      </li>
    </ul>
    <p v-else class="text-[13px] text-fg-muted" data-testid="events-none">
      {{ t('leads.events.profile.none') }}
    </p>
    <BaseButton
      v-if="canManage && !closed"
      class="mt-3"
      size="sm"
      variant="secondary"
      data-testid="events-register"
      @click="emit('register')"
    >
      {{ t('leads.events.profile.register') }}
    </BaseButton>
  </section>
</template>
