<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import EventRow from './EventRow.vue'
import { addDays, todayTashkent } from '@/lib/dates'
import { api } from '@/lib/http'
import type { ParentEvent } from '@/lib/types'
import { kids } from '@/stores/children'

/** Bosh sahifadagi eng yaqin tadbir. Faqat summary `events: true` bo'lganda qo'yiladi; xatoda chiqmaydi */
const { t } = useI18n()
const next = ref<ParentEvent | null>(null)
let seq = 0

async function load() {
  const mine = ++seq
  try {
    const today = todayTashkent()
    const list = await api<ParentEvent[]>(
      `/parent/events?from=${addDays(today, -7)}&to=${addDays(today, 86)}`,
    )
    if (mine === seq) next.value = list.find((e) => !e.past && e.status === 'active') ?? null
  } catch {
    if (mine === seq) next.value = null
  }
}
onMounted(load)
watch(() => kids.currentId, load)
</script>

<template>
  <section v-if="next" class="space-y-2" :aria-label="t('events.next')" data-testid="home-event">
    <div class="flex items-center justify-between gap-2">
      <h2 class="text-sm font-semibold text-fg-soft">{{ t('events.next') }}</h2>
      <RouterLink
        to="/events"
        class="inline-flex min-h-11 items-center text-sm font-semibold text-brand"
        >{{ t('events.all') }} →</RouterLink
      >
    </div>
    <EventRow :event="next" />
  </section>
</template>
