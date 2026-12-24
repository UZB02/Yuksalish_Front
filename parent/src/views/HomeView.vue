<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import Avatar from '@/components/Avatar.vue'
import HomeAnnouncementCard from '@/components/HomeAnnouncementCard.vue'
import HomeEventCard from '@/components/HomeEventCard.vue'
import HomeHomeworkCard from '@/components/HomeHomeworkCard.vue'
import Icon from '@/components/Icon.vue'
import PageHead from '@/components/PageHead.vue'
import StateBox from '@/components/StateBox.vue'
import { addDays, dayMonth, mondayOf, weekdayDayMonth } from '@/lib/dates'
import { daysUntil, fmtSum, periodMonth } from '@/lib/money'
import { fmtAvg, fmtPercent, gradeClass, statusKey } from '@/lib/ui'
import type { DayStatus } from '@/lib/types'
import { currentChild, kids, loadSummary } from '@/stores/children'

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

const child = computed(() => currentChild())
const photoPath = computed(() =>
  child.value?.hasPhoto ? `/parent/children/${child.value.linkId}/photo` : null,
)
// Holat: faqat yozilgan davomat bo'yicha; yozilmagan bo'lsa pill chiqmaydi
const problem = computed(() => !!todayStatus.value && todayStatus.value !== 'present')
const feed = computed(() =>
  [...(s.value?.grades?.today ?? [])].sort((a, b) => (a.lessonNo ?? 99) - (b.lessonNo ?? 99)),
)
const dayAvg = computed(() => {
  const g = s.value?.grades?.today ?? []
  return g.length ? g.reduce((a, x) => a + x.value, 0) / g.length : null
})
// Hafta tasmasi Du–Sh: kun holati nuqtasi (ok/warn/bad), bugun tanlangan
const week = computed(() => {
  const w = s.value?.attendance?.week
  if (!w || !s.value) return null
  const by = new Map(w.days.map((d) => [d.date, d.status]))
  const mon = mondayOf(s.value.date)
  return Array.from({ length: 6 }, (_, i) => {
    const date = addDays(mon, i)
    return { i, date, status: by.get(date) ?? null, today: date === s.value?.date }
  })
})
const dotClass = (st: DayStatus | null) =>
  st === 'present'
    ? 'bg-ok'
    : st === 'late' || st === 'partial' || st === 'absent_excused'
      ? 'bg-warn'
      : st === 'absent_unexcused'
        ? 'bg-bad'
        : 'bg-transparent'
// Moliya kartasi: qarz (balance > 0), avans (< 0) yoki qarz yo'q
const fin = computed(() => s.value?.finance ?? null)
const finDue = computed(() => {
  const f = fin.value
  if (!f) return null
  if (f.overdue > 0)
    return { overdue: true, text: t('finance.overdue', { amount: fmtSum(f.overdue, t) }) }
  if (!f.next || !s.value) return null
  const n = daysUntil(f.next.dueDate, s.value.date)
  const base = t('finance.dueSoon', {
    month: periodMonth(f.next.period, t),
    date: dayMonth(f.next.dueDate, t),
  })
  if (n < 0) return { overdue: true, text: base }
  return {
    overdue: false,
    text: `${base} (${n === 0 ? t('finance.dueToday') : t('finance.daysLeft', { n })})`,
  }
})
const barClass = (v: number) => (v >= 4 ? 'bg-brand' : v === 3 ? 'bg-warn' : 'bg-bad')
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('home.greeting')">
      <template #default="{ openSheet }">
        <button
          v-if="child"
          type="button"
          class="flex min-h-11 max-w-[11rem] items-center gap-2 rounded-full bg-surface py-1 pl-1 pr-3 shadow-sm"
          :aria-label="t('child.choose')"
          aria-haspopup="dialog"
          @click="openSheet()"
        >
          <Avatar :name="child.fullName" :photo-path="photoPath" :size="32" />
          <span class="min-w-0 truncate text-sm font-semibold">{{
            child.fullName.split(' ')[0]
          }}</span>
          <Icon name="down" class="!h-4 !w-4 text-fg-soft" />
        </button>
      </template>
    </PageHead>

    <HomeAnnouncementCard />

    <StateBox
      :loading="!s && kids.summaryLoading"
      :error="!s && kids.summaryError"
      @retry="loadSummary()"
    >
      <div v-if="s" class="space-y-4">
        <p class="-mt-3 text-sm text-fg-soft">{{ weekdayDayMonth(s.date, t) }}</p>

        <RouterLink
          v-if="week"
          to="/attendance"
          class="grid grid-cols-6 gap-1.5"
          :aria-label="t('home.week')"
        >
          <span
            v-for="d in week"
            :key="d.date"
            class="flex flex-col items-center gap-1 rounded-2xl py-2"
            :class="d.today ? 'bg-brand text-brand-fg' : 'bg-surface'"
            :aria-label="`${weekdayDayMonth(d.date, t)}: ${t(statusKey(d.status))}`"
          >
            <span class="text-xs" :class="d.today ? '' : 'text-fg-soft'">{{
              t(`weekdaysShort.${d.i}`)
            }}</span>
            <span class="text-base font-bold">{{ Number(d.date.slice(8)) }}</span>
            <span
              class="h-1.5 w-1.5 rounded-full"
              :class="[dotClass(d.status), d.today && d.status ? 'ring-2 ring-brand-fg' : '']"
              aria-hidden="true"
            />
          </span>
        </RouterLink>

        <HomeHomeworkCard />

        <section class="hero" :aria-label="t('home.dayTitle')">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-lg font-bold">{{ t('home.dayTitle') }}</h2>
            <span
              v-if="todayStatus"
              class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
              :class="problem ? 'bg-surface text-fg' : 'bg-brand-soft text-brand'"
              ><span v-if="problem" class="h-2 w-2 rounded-full bg-warn" aria-hidden="true" />{{
                problem ? t('home.attention') : t('home.allGood')
              }}</span
            >
          </div>
          <div class="mt-3 grid grid-cols-3 gap-2">
            <div v-if="today && today.lessons" class="hero-in p-3">
              <p class="text-2xl font-extrabold">{{ today.attended }}/{{ today.lessons }}</p>
              <p class="hero-sub text-xs">{{ t('home.inLessons') }}</p>
            </div>
            <div v-if="s.grades" class="hero-in p-3">
              <p class="text-2xl font-extrabold">{{ s.grades.today.length }}</p>
              <p class="hero-sub text-xs">{{ t('home.newGrades') }}</p>
            </div>
            <div v-if="s.grades" class="hero-in p-3">
              <p class="text-2xl font-extrabold">{{ fmtAvg(dayAvg) }}</p>
              <p class="hero-sub text-xs">{{ t('home.dayAvg') }}</p>
            </div>
          </div>
        </section>

        <HomeEventCard v-if="s.events === true" />

        <RouterLink
          v-if="s.surveys && (s.surveysPending ?? 0) > 0"
          to="/surveys"
          class="card flex items-center gap-3"
          data-testid="home-surveys"
        >
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-brand"
            ><Icon name="doc"
          /></span>
          <span class="flex-1 font-semibold">{{
            t('surveys.newCount', { n: s.surveysPending })
          }}</span>
          <Icon name="chevron" class="text-fg-soft" />
        </RouterLink>

        <RouterLink
          v-if="fin"
          to="/finance"
          class="card block"
          :class="fin.balance > 0 ? 'border-bad/40' : ''"
          :aria-label="t('finance.cardTitle')"
          data-testid="home-finance"
        >
          <span class="flex items-center justify-between gap-2">
            <span class="font-semibold">{{ t('finance.cardTitle') }}</span>
            <span
              class="rounded-full px-2.5 py-1 text-xs font-semibold"
              :class="fin.balance > 0 ? 'bg-bad/15 text-bad' : 'bg-ok/15 text-ok'"
              >{{
                fin.balance > 0
                  ? t('finance.debt')
                  : fin.balance < 0
                    ? t('finance.advance')
                    : t('finance.noDebt')
              }}</span
            >
          </span>
          <span
            v-if="fin.balance !== 0"
            class="mt-1 block text-2xl font-bold tabular-nums"
            :class="fin.balance > 0 ? 'text-bad' : 'text-ok'"
            data-testid="home-finance-amount"
            >{{ fin.balance < 0 ? '+ ' : '' }}{{ fmtSum(Math.abs(fin.balance), t) }}</span
          >
          <span v-if="fin.balance < 0 && !finDue" class="mt-0.5 block text-sm text-fg-soft">{{
            t('finance.advanceHint')
          }}</span>
          <span
            v-if="finDue"
            class="mt-0.5 block text-sm"
            :class="finDue.overdue ? 'font-semibold text-bad' : 'text-fg-soft'"
            data-testid="home-finance-due"
            >{{ finDue.text }}</span
          >
          <span class="mt-2 flex items-center gap-1 text-sm font-semibold text-brand"
            >{{ t('finance.details') }} <Icon name="chevron" class="!h-4 !w-4"
          /></span>
        </RouterLink>

        <section v-if="feed.length" class="card p-0" :aria-label="t('home.lessonFeed')">
          <h2 class="px-4 pt-3 text-sm font-semibold text-fg-soft">{{ t('home.lessonFeed') }}</h2>
          <ul>
            <li v-for="(g, i) in feed" :key="i" class="row">
              <span class="w-12 shrink-0 text-xs font-medium text-fg-soft">{{
                g.lessonNo ? t('common.lessonNo', { n: g.lessonNo }) : ''
              }}</span>
              <span class="h-9 w-[3px] shrink-0 rounded-full" :class="barClass(g.value)" />
              <span class="min-w-0 flex-1">
                <span class="block truncate font-semibold">{{ g.subject }}</span>
                <span v-if="g.comment" class="block truncate text-sm text-fg-soft">{{
                  g.comment
                }}</span>
              </span>
              <span
                class="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg text-base font-bold"
                :class="gradeClass(g.value)"
                >{{ g.value }}</span
              >
            </li>
          </ul>
        </section>

        <section v-if="s.conduct && s.conduct.today.length" class="card p-0">
          <h2 class="px-4 pt-3 text-sm font-semibold text-fg-soft">{{ t('home.todayConduct') }}</h2>
          <ul>
            <li v-for="(c, i) in s.conduct.today" :key="i" class="row">
              <span
                class="flex h-[34px] min-w-[34px] items-center justify-center rounded-lg px-2 text-base font-bold"
                :class="c.value >= 0 ? 'bg-brand-soft text-brand' : 'bg-bad/15 text-bad'"
                >{{ c.value > 0 ? '+' : '' }}{{ c.value }}</span
              >
              <span class="min-w-0 flex-1 truncate font-medium">{{ c.typeName }}</span>
            </li>
          </ul>
        </section>

        <section v-if="s.tomorrow && s.tomorrow.changes.length" class="rounded-[20px] bg-muted p-0">
          <div class="flex items-center justify-between gap-2 px-4 pt-3">
            <h2 class="text-sm font-semibold text-fg-soft">
              {{ t('home.tomorrowChanges') }} · {{ dayMonth(s.tomorrow.date, t) }}
            </h2>
            <span class="rounded-full bg-brand px-2.5 py-0.5 text-xs font-bold text-brand-fg">{{
              t('home.tomorrowBadge')
            }}</span>
          </div>
          <ul>
            <li v-for="(l, i) in s.tomorrow.changes" :key="i" class="row">
              <span
                class="flex h-10 w-10 items-center justify-center rounded-xl bg-warn/25 font-bold text-fg"
                >{{ l.lessonNo }}</span
              >
              <span class="min-w-0 flex-1">
                <span
                  class="block truncate font-medium"
                  :class="{ 'line-through text-fg-soft': l.cancelled }"
                  >{{ l.subject }}</span
                >
                <span class="block text-sm text-fg-soft">{{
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

        <section class="grid grid-cols-3 gap-2" :aria-label="t('home.stats')">
          <RouterLink
            v-if="s.grades"
            to="/grades"
            class="card flex min-h-20 flex-col justify-between p-3"
          >
            <span class="text-xs text-fg-soft">{{ t('home.average') }}</span>
            <span class="text-2xl font-extrabold">{{ fmtAvg(s.grades.current?.average) }}</span>
          </RouterLink>
          <RouterLink
            v-if="s.attendance"
            to="/attendance"
            class="card flex min-h-20 flex-col justify-between p-3"
          >
            <span class="text-xs text-fg-soft">{{ t('home.attRate') }}</span>
            <span class="text-2xl font-extrabold">{{ fmtPercent(s.attendance.month?.rate) }}</span>
          </RouterLink>
          <RouterLink
            v-if="s.rating"
            to="/rating"
            class="card flex min-h-20 flex-col justify-between p-3"
          >
            <span class="text-xs text-fg-soft">{{ t('home.rating') }}</span>
            <span class="flex items-baseline gap-1 text-2xl font-extrabold">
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
      </div>
    </StateBox>
  </div>
</template>
