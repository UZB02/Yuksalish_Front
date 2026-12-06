<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Icon from '@/components/Icon.vue'
import PageHead from '@/components/PageHead.vue'
import StateBox from '@/components/StateBox.vue'
import { addDays, dayMonth, mondayOf, todayTashkent, weekdayIndex } from '@/lib/dates'
import { useChildLoad } from '@/lib/load'
import type { Lesson } from '@/lib/types'

interface Day {
  date: string
  weekday: number
  lessons: Lesson[]
}

const { t } = useI18n()
const today = todayTashkent()
// Yakshanba kuni keyingi hafta ochiladi (ertangi darslar)
const thisWeek = weekdayIndex(today) === 6 ? mondayOf(addDays(today, 1)) : mondayOf(today)
const weekStart = ref(thisWeek)
const selected = ref(weekdayIndex(today) === 6 ? thisWeek : today)

const { data, loading, error, hidden, reload } = useChildLoad<{
  from: string
  to: string
  days: Day[]
}>((id) => `/parent/children/${id}/timetable?week=${weekStart.value}`, {
  section: 'timetable',
  deps: () => weekStart.value,
})

// Du–Sh tasmasi (6 kun)
const strip = computed(() => Array.from({ length: 6 }, (_, i) => addDays(weekStart.value, i)))
watch(weekStart, (w) => {
  selected.value = w === mondayOf(today) && weekdayIndex(today) < 6 ? today : w
})
const day = computed(() => data.value?.days.find((d) => d.date === selected.value) ?? null)
const lessons = computed(() => day.value?.lessons ?? [])
const changes = computed(() => lessons.value.filter((l) => l.change || l.cancelled))
const weekLabel = computed(() =>
  weekStart.value === thisWeek ? t('tt.thisWeek') : dayMonth(weekStart.value, t),
)
const changeText = (l: Lesson) => (l.cancelled ? t('tt.cancelled') : t(`tt.change.${l.change}`))
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('menu.timetable')" back>
      <div class="flex items-center rounded-full border border-line bg-surface">
        <button
          type="button"
          class="flex h-10 w-9 items-center justify-center rounded-full"
          :aria-label="t('common.prevWeek')"
          @click="weekStart = addDays(weekStart, -7)"
        >
          <Icon name="back" class="!h-4 !w-4" />
        </button>
        <span class="whitespace-nowrap text-sm font-semibold" aria-live="polite">{{
          weekLabel
        }}</span>
        <button
          type="button"
          class="flex h-10 w-9 items-center justify-center rounded-full"
          :aria-label="t('common.nextWeek')"
          @click="weekStart = addDays(weekStart, 7)"
        >
          <Icon name="chevron" class="!h-4 !w-4" />
        </button>
      </div>
    </PageHead>

    <div class="grid grid-cols-6 gap-1.5" role="tablist" :aria-label="t('menu.timetable')">
      <button
        v-for="d in strip"
        :key="d"
        type="button"
        role="tab"
        class="flex min-h-14 flex-col items-center justify-center rounded-2xl border leading-tight"
        :class="
          selected === d ? 'border-brand bg-brand text-brand-fg' : 'border-line bg-surface text-fg'
        "
        :aria-selected="selected === d"
        :aria-label="dayMonth(d, t)"
        @click="selected = d"
      >
        <span class="text-sm font-bold">{{ t(`weekdaysShort.${weekdayIndex(d)}`) }}</span>
        <span
          class="text-xs"
          :class="selected === d ? 'text-brand-fg/80' : d === today ? 'text-brand' : 'text-fg-soft'"
          >{{ Number(d.slice(8)) }}</span
        >
      </button>
    </div>

    <StateBox :loading="loading && !data" :error="error" :hidden="hidden" @retry="reload">
      <div v-if="data" class="space-y-4">
        <ul v-if="changes.length" class="space-y-2">
          <li
            v-for="l in changes"
            :key="l.lessonNo"
            class="flex items-center gap-3 rounded-2xl bg-warn/15 px-3 py-2 text-sm"
          >
            <span
              class="shrink-0 rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-warn"
              >{{ t('tt.changeTag') }}</span
            >
            <span class="min-w-0 font-medium text-fg">
              {{ t('common.lessonNo', { n: l.lessonNo }) }}: {{ changeText(l)
              }}<template v-if="l.originalSubject && !l.cancelled">
                · {{ t('tt.was', { s: l.originalSubject }) }}</template
              >
            </span>
          </li>
        </ul>

        <p v-if="!lessons.length" class="card py-8 text-center text-fg-soft">
          {{ t('tt.empty') }}
        </p>
        <ul v-else class="card divide-y divide-line px-1 py-1">
          <li v-for="l in lessons" :key="l.lessonNo" class="row">
            <span
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-bold"
              :class="l.change || l.cancelled ? 'bg-warn/15 text-warn' : 'bg-muted text-brand'"
              >{{ l.lessonNo }}</span
            >
            <span class="min-w-0 flex-1">
              <span
                class="block truncate font-semibold"
                :class="{ 'text-fg-soft line-through': l.cancelled }"
                >{{ l.subject }}</span
              >
              <span v-if="l.teacherName" class="block truncate text-sm text-fg-soft">{{
                l.teacherName
              }}</span>
            </span>
            <span
              v-if="l.change || l.cancelled"
              class="shrink-0 rounded-full bg-warn/15 px-2 py-0.5 text-xs font-semibold text-warn"
              >{{ changeText(l) }}</span
            >
          </li>
        </ul>
      </div>
    </StateBox>
  </div>
</template>
