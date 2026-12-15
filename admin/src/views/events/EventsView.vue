<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { CalendarDays, Plus } from 'lucide-vue-next'
import type { AdmissionEvent } from '@/api/admissionEvents.api'
import EventCard from '@/components/events/EventCard.vue'
import EventFormModal from '@/components/events/EventFormModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useEventsList } from '@/composables/useEventsList'
import type { EventsTab } from '@/composables/useEventsList'
import { useAuthStore } from '@/stores/auth'

/** Tadbirlar sahifasi (docs/LIDLAR_MAKET.html, 8-ekran): Kelgusi / O'tgan, kartalar, "+ Tadbir" */
const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const list = useEventsList()
const canManage = computed(() => auth.hasPermission('leads.manage'))
const now = new Date()
const formOpen = ref(false)

const TABS: EventsTab[] = ['upcoming', 'past']

function onSaved(e: AdmissionEvent) {
  formOpen.value = false
  void router.push({ name: 'admission-event', params: { id: e.id } })
}

onMounted(() => void list.load())
</script>

<template>
  <div>
    <PageHeader :title="t('leads.events.title')" :description="t('leads.events.subtitle')">
      <template #actions>
        <div
          class="inline-flex rounded-lg border border-border bg-surface p-0.5"
          role="tablist"
          :aria-label="t('leads.events.title')"
        >
          <button
            v-for="x in TABS"
            :key="x"
            type="button"
            role="tab"
            :aria-selected="list.tab.value === x"
            class="h-9 rounded-md px-3 text-sm font-medium transition-colors"
            :class="
              list.tab.value === x ? 'bg-primary-600 text-white' : 'text-fg-muted hover:text-fg'
            "
            :data-testid="`tab-${x}`"
            @click="list.tab.value = x"
          >
            {{ t(`leads.events.tabs.${x}`) }}
            <span class="ml-1 text-[13px] opacity-80">{{ list[x].value.length }}</span>
          </button>
        </div>
        <BaseButton v-if="canManage" data-testid="event-new" @click="formOpen = true">
          <Plus class="h-4 w-4" aria-hidden="true" />{{ t('leads.events.newEvent') }}
        </BaseButton>
      </template>
    </PageHeader>

    <div v-if="list.loading.value" class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      <Skeleton v-for="i in 3" :key="i" class="h-36 w-full" />
    </div>
    <div
      v-else-if="list.error.value"
      class="rounded-xl border border-border bg-surface p-6 text-center"
      role="alert"
    >
      <p class="text-sm text-fg">{{ t('leads.loadError') }}</p>
      <BaseButton class="mt-3" variant="secondary" @click="list.load()">{{
        t('common.retry')
      }}</BaseButton>
    </div>
    <div
      v-else-if="list.shown.value.length"
      class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
      data-testid="event-grid"
    >
      <EventCard v-for="e in list.shown.value" :key="e.id" :event="e" :now="now" />
    </div>
    <EmptyState
      v-else
      :icon="CalendarDays"
      :title="t(`leads.events.empty.${list.tab.value}`)"
      :description="
        list.tab.value === 'upcoming' && canManage ? t('leads.events.empty.hint') : undefined
      "
    >
      <BaseButton v-if="list.tab.value === 'upcoming' && canManage" @click="formOpen = true">
        <Plus class="h-4 w-4" aria-hidden="true" />{{ t('leads.events.newEvent') }}
      </BaseButton>
    </EmptyState>

    <EventFormModal :open="formOpen" @close="formOpen = false" @saved="onSaved" />
  </div>
</template>
