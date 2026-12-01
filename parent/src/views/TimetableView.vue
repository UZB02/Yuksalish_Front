<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Icon from '@/components/Icon.vue'
import StateBox from '@/components/StateBox.vue'
import { addDays, dayMonth, mondayOf, todayTashkent, weekdayDayMonth } from '@/lib/dates'
import { useChildLoad } from '@/lib/load'
import type { Lesson } from '@/lib/types'

interface Day {
  date: string
  weekday: number
  lessons: Lesson[]
}

const { t } = useI18n()
const today = todayTashkent()
type Tab = 'yesterday' | 'today' | 'tomorrow' | 'week'
const tab = ref<Tab>('today')
const weekStart = ref(mondayOf(today))
const tabs: Tab[] = ['yesterday', 'today', 'tomorrow', 'week']

const date = computed(() =>
  tab.value === 'yesterday'
    ? addDays(today, -1)
    : tab.value === 'tomorrow'
      ? addDays(today, 1)
      : today,
)
const dayQ = useChildLoad<Day>(
  (id) => (tab.value === 'week' ? null : `/parent/children/${id}/timetable?date=${date.value}`),
  { section: 'timetable', deps: () => `${tab.value}` },
)
const weekQ = useChildLoad<{ from: string; to: string; days: Day[] }>(
  (id) =>
    tab.value === 'week' ? `/parent/children/${id}/timetable?week=${weekStart.value}` : null,
  { section: 'timetable', deps: () => `${tab.value}${weekStart.value}` },
)
const q = computed(() => (tab.value === 'week' ? weekQ : dayQ))
const isHidden = computed(() => dayQ.hidden.value || weekQ.hidden.value)
</script>

<template>
  <div class="space-y-4">
    <div class="flex gap-2" role="tablist" :aria-label="t('menu.timetable')">
      <button
        v-for="k in tabs"
        :key="k"
        type="button"
        role="tab"
        class="chip flex-1 justify-center"
        :class="{ 'chip-on': tab === k }"
        :aria-selected="tab === k"
        @click="tab = k"
      >
        {{ t(`tt.${k}`) }}
      </button>
    </div>

    <StateBox
      :loading="q.loading.value && !q.data.value"
      :error="q.error.value"
      :hidden="isHidden"
      @retry="q.reload()"
    >
      <template v-if="tab !== 'week' && dayQ.data.value">
        <h2 class="font-bold">{{ weekdayDayMonth(dayQ.data.value.date, t) }}</h2>
        <p v-if="!dayQ.data.value.lessons.length" class="card py-8 text-center text-fg-soft">
          {{ t('tt.empty') }}
        </p>
        <ul v-else class="card divide-y divide-line p-0">
          <li
            v-for="l in dayQ.data.value.lessons"
            :key="l.lessonNo"
            class="row"
            :class="{ 'bg-warn/10': l.change && !l.cancelled }"
          >
            <span
              class="flex h-10 w-10 items-center justify-center rounded-xl font-bold"
              :class="l.change || l.cancelled ? 'bg-warn/20 text-warn' : 'bg-muted'"
              >{{ l.lessonNo }}</span
            >
            <span class="min-w-0 flex-1">
              <span
                class="block truncate font-semibold"
                :class="{ 'line-through text-fg-soft': l.cancelled }"
                >{{ l.subject }}</span
              >
              <span v-if="l.teacherName" class="block truncate text-sm text-fg-soft">{{
                l.teacherName
              }}</span>
              <span v-if="l.change || l.cancelled" class="block text-sm font-medium text-warn">
                {{ l.cancelled ? t('tt.cancelled') : t(`tt.change.${l.change}`)
                }}<template v-if="l.originalSubject && !l.cancelled">
                  · {{ t('tt.was', { s: l.originalSubject }) }}</template
                >
              </span>
            </span>
          </li>
        </ul>
      </template>

      <template v-else-if="tab === 'week' && weekQ.data.value">
        <div class="flex items-center justify-between">
          <button
            type="button"
            class="flex h-12 w-12 items-center justify-center rounded-full"
            :aria-label="t('common.prevWeek')"
            @click="weekStart = addDays(weekStart, -7)"
          >
            <Icon name="back" />
          </button>
          <h2 class="font-bold">
            {{ dayMonth(weekQ.data.value.from, t) }} – {{ dayMonth(weekQ.data.value.to, t) }}
          </h2>
          <button
            type="button"
            class="flex h-12 w-12 items-center justify-center rounded-full"
            :aria-label="t('common.nextWeek')"
            @click="weekStart = addDays(weekStart, 7)"
          >
            <Icon name="chevron" />
          </button>
        </div>
        <section
          v-for="d in weekQ.data.value.days.filter((x) => x.lessons.length)"
          :key="d.date"
          class="card p-0"
        >
          <h3
            class="px-4 pt-3 text-sm font-bold"
            :class="d.date === today ? 'text-brand' : 'text-fg-soft'"
          >
            {{ weekdayDayMonth(d.date, t) }}
          </h3>
          <ul class="divide-y divide-line">
            <li
              v-for="l in d.lessons"
              :key="l.lessonNo"
              class="row min-h-12"
              :class="{ 'bg-warn/10': l.change && !l.cancelled }"
            >
              <span class="w-6 text-center font-bold text-fg-soft">{{ l.lessonNo }}</span>
              <span
                class="min-w-0 flex-1 truncate font-medium"
                :class="{ 'line-through text-fg-soft': l.cancelled }"
                >{{ l.subject }}</span
              >
              <span v-if="l.cancelled || l.change" class="text-xs font-semibold text-warn">{{
                l.cancelled ? t('tt.cancelled') : t(`tt.change.${l.change}`)
              }}</span>
            </li>
          </ul>
        </section>
        <p
          v-if="!weekQ.data.value.days.some((x) => x.lessons.length)"
          class="card py-8 text-center text-fg-soft"
        >
          {{ t('tt.empty') }}
        </p>
      </template>
    </StateBox>
  </div>
</template>
