<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { dateTile, eventTags, tagClass, whenWhere } from '@/lib/events'
import type { ParentEvent } from '@/lib/types'

/** Ro'yxat va Bosh sahifadagi tadbir kartasi: sana plitkasi, sarlavha, vaqt/joy, holat */
const props = defineProps<{ event: ParentEvent }>()
const { t } = useI18n()
const date = computed(() => dateTile(props.event, t))
const tags = computed(() => eventTags(props.event))
</script>

<template>
  <RouterLink
    :to="`/events/${event.id}`"
    class="card flex gap-3"
    :class="event.status === 'cancelled' ? 'opacity-60' : ''"
    :data-testid="`event-item-${event.id}`"
  >
    <span
      class="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-muted text-brand"
    >
      <span class="text-xl font-extrabold leading-none">{{ date.day }}</span>
      <span class="text-xs">{{ date.month }}</span>
    </span>
    <span class="min-w-0 flex-1 space-y-1">
      <span class="block font-bold leading-snug [overflow-wrap:anywhere]">{{ event.title }}</span>
      <span class="block text-sm text-fg-soft [overflow-wrap:anywhere]">{{
        whenWhere(event, t)
      }}</span>
      <span v-if="tags.length" class="flex flex-wrap gap-1">
        <span
          v-for="tag in tags"
          :key="tag"
          class="rounded-full px-2 py-0.5 text-xs font-semibold"
          :class="tagClass[tag]"
          >{{ t(`events.tag.${tag}`) }}</span
        >
      </span>
    </span>
  </RouterLink>
</template>
