<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { CalendarDays } from 'lucide-vue-next'
import { admissionEventsApi } from '@/api/admissionEvents.api'
import type { AdmissionEvent } from '@/api/admissionEvents.api'
import Skeleton from '@/components/ui/Skeleton.vue'
import { evDateTime, tashkentDate, totalCapacity } from '@/utils/events'

/** Lidlar sahifasidagi "Yaqin tadbirlar" ixcham qatori: kelgusi 7 kun, 3 tagacha, "hammasi" havolasi */
const SHOWN = 3
const { t } = useI18n()
const items = ref<AdmissionEvent[]>([])
const loading = ref(true)

onMounted(async () => {
  try {
    const now = new Date()
    const r = await admissionEventsApi.list({
      status: 'planned',
      from: tashkentDate(now),
      to: tashkentDate(now, 7),
    })
    const t0 = now.getTime()
    items.value = r.items
      .filter((e) => new Date(e.endsAt ?? e.startsAt).getTime() >= t0)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  } catch {
    // Qator qo'shimcha: xatoda jim bo'sh holat
    items.value = []
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <section
    class="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-4 py-3"
    :aria-label="t('leads.events.upcoming.title')"
    data-testid="upcoming-events"
  >
    <span class="inline-flex items-center gap-1.5 text-sm font-semibold text-fg">
      <CalendarDays class="h-4 w-4 text-primary-600" aria-hidden="true" />{{
        t('leads.events.upcoming.title')
      }}
    </span>
    <Skeleton v-if="loading" class="h-7 w-48" />
    <span
      v-else-if="items.length === 0"
      class="text-[13px] text-fg-muted"
      data-testid="upcoming-empty"
    >
      {{ t('leads.events.upcoming.empty') }}
    </span>
    <RouterLink
      v-for="e in items.slice(0, SHOWN)"
      :key="e.id"
      :to="{ name: 'admission-event', params: { id: e.id } }"
      class="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-[13px] text-fg hover:bg-surface-muted"
      data-testid="upcoming-chip"
    >
      <b class="font-semibold">{{ evDateTime(e.startsAt) }}</b>
      {{ e.title }}
      <span class="text-fg-muted"
        >{{ e.registeredCount
        }}<template v-if="totalCapacity(e)"> / {{ totalCapacity(e) }}</template></span
      >
    </RouterLink>
    <RouterLink
      :to="{ name: 'admission-events' }"
      class="ml-auto text-[13px] font-medium text-primary-700 hover:underline"
      data-testid="upcoming-all"
    >
      {{ t('leads.events.upcoming.all') }}
    </RouterLink>
  </section>
</template>
