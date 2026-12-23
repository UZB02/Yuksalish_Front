<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import EventRow from '@/components/EventRow.vue'
import PageHead from '@/components/PageHead.vue'
import StateBox from '@/components/StateBox.vue'
import { addDays, todayTashkent } from '@/lib/dates'
import { api, isNotFound } from '@/lib/http'
import type { ParentEvent } from '@/lib/types'

const { t } = useI18n()
type Tab = 'upcoming' | 'past'
const TABS: Tab[] = ['upcoming', 'past']

const tab = ref<Tab>('upcoming')
const items = ref<ParentEvent[]>([])
const loading = ref(true)
const error = ref(false)
const hidden = ref(false)
let seq = 0

/** Server oralig'i ko'pi bilan 93 kun; boshlanib bo'lgan, lekin tugamagan tadbir uchun 7 kun ortga */
function range(x: Tab) {
  const today = todayTashkent()
  return x === 'upcoming'
    ? { from: addDays(today, -7), to: addDays(today, 86) }
    : { from: addDays(today, -93), to: today }
}

async function load() {
  const mine = ++seq
  loading.value = true
  error.value = false
  hidden.value = false
  try {
    const { from, to } = range(tab.value)
    const r = await api<ParentEvent[]>(`/parent/events?from=${from}&to=${to}`)
    if (mine !== seq) return
    items.value = r
  } catch (e) {
    if (mine !== seq) return
    items.value = []
    if (isNotFound(e)) hidden.value = true
    else error.value = true
  } finally {
    if (mine === seq) loading.value = false
  }
}

function setTab(x: Tab) {
  if (x === tab.value) return
  tab.value = x
  items.value = []
  void load()
}

onMounted(load)

const shown = computed(() =>
  tab.value === 'upcoming'
    ? items.value.filter((e) => !e.past)
    : items.value.filter((e) => e.past).reverse(),
)
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('events.title')" back no-bell />

    <div class="seg" role="group" :aria-label="t('events.tabs')">
      <button
        v-for="x in TABS"
        :key="x"
        type="button"
        class="seg-btn"
        :class="tab === x ? 'seg-on' : ''"
        :aria-pressed="tab === x"
        :data-testid="`events-tab-${x}`"
        @click="setTab(x)"
      >
        {{ t(`events.${x}`) }}
      </button>
    </div>

    <StateBox
      :loading="loading"
      :error="error"
      :hidden="hidden"
      :empty="!shown.length"
      :empty-text="t(tab === 'upcoming' ? 'events.emptyUpcoming' : 'events.emptyPast')"
      @retry="load()"
    >
      <ul class="space-y-2" data-testid="events-list">
        <li v-for="e in shown" :key="e.id">
          <EventRow :event="e" />
        </li>
      </ul>
    </StateBox>
  </div>
</template>
