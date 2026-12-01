<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import Icon from '@/components/Icon.vue'
import StateBox from '@/components/StateBox.vue'
import { dayMonth, weekdayDayMonth } from '@/lib/dates'
import { fmtAvg, fmtPercent, gradeClass, statusClass, statusKey } from '@/lib/ui'
import { kids, loadSummary } from '@/stores/children'

const { t } = useI18n()
const s = computed(() => kids.summary)

onMounted(() => {
  // keshdagi ma'lumot ko'rsatiladi, fonda yangilanadi
  if (kids.currentId && !kids.summaryLoading) void loadSummary()
})

const today = computed(() => s.value?.attendance?.today ?? null)
const todayStatus = computed(() =>
  today.value?.recorded === false ? null : (today.value?.status ?? null),
)
const rating = computed(() => s.value?.rating ?? null)
</script>

<template>
  <StateBox
    :loading="!s && kids.summaryLoading"
    :error="!s && kids.summaryError"
    @retry="loadSummary()"
  >
    <div v-if="s" class="space-y-4">
      <p class="text-sm text-fg-soft">{{ weekdayDayMonth(s.date, t) }}</p>

      <section v-if="s.attendance" class="card" :aria-label="t('home.today')">
        <h2 class="text-sm font-medium text-fg-soft">{{ t('home.today') }}</h2>
        <div class="mt-2 flex items-center gap-3">
          <span class="rounded-xl px-4 py-2 text-xl font-bold" :class="statusClass(todayStatus)">{{
            t(statusKey(todayStatus))
          }}</span>
          <span v-if="today && today.lessons" class="text-sm text-fg-soft">{{
            t('home.lessonsCame', { a: today.attended, n: today.lessons })
          }}</span>
        </div>
      </section>

      <section class="grid grid-cols-3 gap-2" :aria-label="t('home.stats')">
        <RouterLink
          v-if="s.grades"
          to="/grades"
          class="card flex min-h-24 flex-col justify-between p-3"
        >
          <span class="text-xs text-fg-soft">{{ t('home.average') }}</span>
          <span class="text-3xl font-extrabold">{{ fmtAvg(s.grades.current?.average) }}</span>
        </RouterLink>
        <RouterLink
          v-if="s.attendance"
          to="/attendance"
          class="card flex min-h-24 flex-col justify-between p-3"
        >
          <span class="text-xs text-fg-soft">{{ t('home.attRate') }}</span>
          <span class="text-3xl font-extrabold">{{ fmtPercent(s.attendance.month?.rate) }}</span>
        </RouterLink>
        <RouterLink
          v-if="s.rating"
          to="/rating"
          class="card flex min-h-24 flex-col justify-between p-3"
        >
          <span class="text-xs text-fg-soft">{{ t('home.rating') }}</span>
          <span class="flex items-baseline gap-1 text-3xl font-extrabold">
            <template v-if="rating?.rated && rating.classRank"
              >{{ rating.classRank
              }}<span class="text-sm font-medium text-fg-soft"
                >/{{ rating.classTotal }}</span
              ></template
            >
            <template v-else>—</template>
          </span>
        </RouterLink>
      </section>

      <section v-if="s.grades && s.grades.today.length" class="card p-0">
        <h2 class="px-4 pt-3 text-sm font-medium text-fg-soft">{{ t('home.todayGrades') }}</h2>
        <ul class="divide-y divide-line">
          <li v-for="(g, i) in s.grades.today" :key="i" class="row">
            <span
              class="flex h-10 w-10 items-center justify-center rounded-xl text-xl font-bold"
              :class="gradeClass(g.value)"
              >{{ g.value }}</span
            >
            <span class="min-w-0 flex-1 truncate font-medium">{{ g.subject }}</span>
          </li>
        </ul>
      </section>

      <section v-if="s.conduct && s.conduct.today.length" class="card p-0">
        <h2 class="px-4 pt-3 text-sm font-medium text-fg-soft">{{ t('home.todayConduct') }}</h2>
        <ul class="divide-y divide-line">
          <li v-for="(c, i) in s.conduct.today" :key="i" class="row">
            <span
              class="flex h-10 min-w-10 items-center justify-center rounded-xl px-2 text-lg font-bold"
              :class="c.value >= 0 ? 'bg-ok/15 text-ok' : 'bg-bad/15 text-bad'"
              >{{ c.value > 0 ? '+' : '' }}{{ c.value }}</span
            >
            <span class="min-w-0 flex-1 truncate font-medium">{{ c.typeName }}</span>
          </li>
        </ul>
      </section>

      <section v-if="s.tomorrow && s.tomorrow.changes.length" class="card p-0">
        <h2 class="px-4 pt-3 text-sm font-medium text-fg-soft">
          {{ t('home.tomorrowChanges') }} · {{ dayMonth(s.tomorrow.date, t) }}
        </h2>
        <ul class="divide-y divide-line">
          <li v-for="(l, i) in s.tomorrow.changes" :key="i" class="row">
            <span
              class="flex h-10 w-10 items-center justify-center rounded-xl bg-warn/15 font-bold text-warn"
              >{{ l.lessonNo }}</span
            >
            <span class="min-w-0 flex-1">
              <span
                class="block truncate font-medium"
                :class="{ 'line-through text-fg-soft': l.cancelled }"
                >{{ l.subject }}</span
              >
              <span class="block text-sm text-warn">{{
                l.cancelled ? t('tt.cancelled') : t(`tt.change.${l.change ?? 'other'}`)
              }}</span>
            </span>
          </li>
        </ul>
        <RouterLink to="/timetable" class="row text-brand"
          ><span class="flex-1 font-semibold">{{ t('home.fullTimetable') }}</span
          ><Icon name="chevron"
        /></RouterLink>
      </section>
    </div>
  </StateBox>
</template>
