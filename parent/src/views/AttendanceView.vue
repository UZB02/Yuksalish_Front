<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BottomSheet from '@/components/BottomSheet.vue'
import Icon from '@/components/Icon.vue'
import PageHead from '@/components/PageHead.vue'
import StateBox from '@/components/StateBox.vue'
import {
  addMonths,
  daysInMonth,
  monthOf,
  todayTashkent,
  weekdayDayMonth,
  weekdayIndex,
} from '@/lib/dates'
import { useChildLoad } from '@/lib/load'
import { api } from '@/lib/http'
import type { AttDay, AttMonth } from '@/lib/types'
import { fmtPercent, statusClass, statusKey } from '@/lib/ui'
import { kids } from '@/stores/children'

const { t } = useI18n()
const nowMonth = monthOf(todayTashkent())
const month = ref(nowMonth)
const { data, loading, error, hidden, reload } = useChildLoad<AttMonth>(
  (id) => `/parent/children/${id}/attendance?month=${month.value}`,
  { section: 'attendance', deps: () => month.value },
)

const byDate = computed(() => new Map((data.value?.days ?? []).map((d) => [d.date, d])))
const cells = computed(() => {
  const lead = weekdayIndex(`${month.value}-01`)
  const n = daysInMonth(month.value)
  return [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: n }, (_, i) => {
      const date = `${month.value}-${String(i + 1).padStart(2, '0')}`
      return { date, day: i + 1, rec: byDate.value.get(date) ?? null }
    }),
  ]
})

// kun tafsiloti
const open = ref(false)
const dayDate = ref('')
const day = ref<AttDay | null>(null)
const dayLoading = ref(false)
const dayError = ref(false)
async function showDay(date: string) {
  dayDate.value = date
  open.value = true
  day.value = null
  dayError.value = false
  dayLoading.value = true
  try {
    day.value = await api<AttDay>(`/parent/children/${kids.currentId}/attendance/${date}`)
  } catch {
    dayError.value = true
  } finally {
    dayLoading.value = false
  }
}

const counts = computed(() => {
  const c = data.value?.counts
  return c
    ? [
        { k: 'present', v: c.present, dot: 'bg-ok' },
        { k: 'late', v: c.late, dot: 'bg-warn' },
        { k: 'absent_excused', v: c.absent_excused, dot: 'bg-brand-soft' },
        { k: 'absent_unexcused', v: c.absent_unexcused, dot: 'bg-bad' },
      ]
    : []
})

// Halqa: r=42 -> aylana uzunligi
const CIRC = 2 * Math.PI * 42
const dash = computed(() => {
  const r = data.value?.rate
  return `${(Math.max(0, Math.min(100, r ?? 0)) / 100) * CIRC} ${CIRC}`
})
const today = todayTashkent()
function cellClass(c: { date: string; rec: { status: string } | null }) {
  if (c.date === today) return 'bg-brand text-brand-fg'
  switch (c.rec?.status) {
    case 'present':
      return 'bg-muted text-fg'
    case 'late':
    case 'partial':
      return 'bg-warn/25 text-fg'
    case 'absent_unexcused':
      return 'bg-bad/25 text-fg'
    case 'absent_excused':
      return 'bg-brand-soft text-brand'
    default:
      return 'text-fg-soft opacity-60'
  }
}
const problemDays = computed(() =>
  (data.value?.days ?? []).filter((d) => d.status !== 'present' && d.date <= today),
)
const legend = [
  { k: 'present', cls: 'bg-muted border border-line' },
  { k: 'late', cls: 'bg-warn/25' },
  { k: 'absent_excused', cls: 'bg-brand-soft' },
  { k: 'absent_unexcused', cls: 'bg-bad/25' },
]
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('nav.attendance')">
      <div class="flex items-center rounded-full bg-surface shadow-sm">
        <button
          type="button"
          class="flex h-11 w-9 items-center justify-center rounded-full"
          :aria-label="t('common.prevMonth')"
          @click="month = addMonths(month, -1)"
        >
          <Icon name="back" class="!h-5 !w-5" />
        </button>
        <span class="min-w-[4.5rem] text-center text-sm font-semibold" aria-live="polite">{{
          t(`monthsNom.${Number(month.slice(5, 7)) - 1}`)
        }}</span>
        <button
          type="button"
          class="flex h-11 w-9 items-center justify-center rounded-full disabled:opacity-30"
          :disabled="month >= nowMonth"
          :aria-label="t('common.nextMonth')"
          @click="month = addMonths(month, 1)"
        >
          <Icon name="chevron" class="!h-5 !w-5" />
        </button>
      </div>
    </PageHead>

    <StateBox :loading="loading && !data" :error="error" :hidden="hidden" @retry="reload">
      <template v-if="data">
        <section class="hero flex items-center gap-4" :aria-label="t('att.rate')">
          <div class="relative h-28 w-28 shrink-0">
            <svg viewBox="0 0 100 100" class="h-full w-full -rotate-90" aria-hidden="true">
              <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                stroke-width="10"
                class="stroke-brand-fg/15"
              />
              <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                stroke-width="10"
                stroke-linecap="round"
                class="stroke-brand-soft"
                :stroke-dasharray="dash"
              />
            </svg>
            <span
              class="absolute inset-0 flex items-center justify-center text-xl font-extrabold"
              >{{ fmtPercent(data.rate) }}</span
            >
          </div>
          <ul class="min-w-0 flex-1 space-y-1.5 text-sm">
            <li v-for="c in counts" :key="c.k" class="flex items-center gap-2">
              <span class="h-2.5 w-2.5 shrink-0 rounded-full" :class="c.dot" aria-hidden="true" />
              <span class="hero-sub min-w-0 flex-1 truncate">{{ t(`att.status.${c.k}`) }}</span>
              <span class="font-bold">{{ c.v }}</span>
            </li>
          </ul>
        </section>

        <div class="card p-3">
          <div
            class="grid grid-cols-7 gap-1 pb-1 text-center text-xs text-fg-soft"
            aria-hidden="true"
          >
            <span v-for="i in 7" :key="i">{{ t(`weekdaysShort.${i - 1}`) }}</span>
          </div>
          <div class="grid grid-cols-7 gap-1">
            <template v-for="(c, i) in cells" :key="i">
              <span v-if="!c" />
              <button
                v-else-if="c.rec"
                type="button"
                class="mx-auto flex h-10 w-full max-w-11 items-center justify-center rounded-xl text-sm font-bold"
                :class="cellClass(c)"
                :aria-label="`${weekdayDayMonth(c.date, t)}: ${t(statusKey(c.rec.status))}`"
                @click="showDay(c.date)"
              >
                {{ c.day }}
              </button>
              <span
                v-else
                class="mx-auto flex h-10 w-full max-w-11 items-center justify-center rounded-xl text-sm"
                :class="cellClass(c)"
                >{{ c.day }}</span
              >
            </template>
          </div>
          <ul
            class="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-fg-soft"
            :aria-label="t('att.legend')"
          >
            <li v-for="l in legend" :key="l.k" class="flex items-center gap-1.5">
              <span class="h-3 w-3 rounded" :class="l.cls" aria-hidden="true" />{{
                t(`att.status.${l.k}`)
              }}
            </li>
            <li class="flex items-center gap-1.5">
              <span class="h-3 w-3 rounded bg-brand" aria-hidden="true" />{{ t('home.today') }}
            </li>
          </ul>
        </div>

        <section v-if="problemDays.length" :aria-label="t('att.problemDays')">
          <h2 class="mb-2 text-sm font-semibold text-fg-soft">{{ t('att.problemDays') }}</h2>
          <ul class="space-y-2">
            <li v-for="d in problemDays" :key="d.date">
              <button
                type="button"
                class="card flex w-full items-center gap-3 p-3 text-left"
                @click="showDay(d.date)"
              >
                <span
                  class="h-9 w-[3px] shrink-0 rounded-full"
                  :class="
                    d.status === 'absent_unexcused'
                      ? 'bg-bad'
                      : d.status === 'absent_excused'
                        ? 'bg-brand'
                        : 'bg-warn'
                  "
                />
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-semibold">{{ weekdayDayMonth(d.date, t) }}</span>
                  <span class="block text-sm text-fg-soft">{{ t(statusKey(d.status)) }}</span>
                </span>
                <Icon name="chevron" class="!h-5 !w-5 text-fg-soft" />
              </button>
            </li>
          </ul>
        </section>
        <p v-if="!data.days.length" class="text-center text-sm text-fg-soft">
          {{ t('att.empty') }}
        </p>
      </template>
    </StateBox>

    <BottomSheet
      :open="open"
      :title="dayDate ? weekdayDayMonth(dayDate, t) : ''"
      @close="open = false"
    >
      <StateBox :loading="dayLoading" :error="dayError" @retry="showDay(dayDate)">
        <template v-if="day">
          <p
            class="mb-3 inline-block rounded-xl px-3 py-1 font-bold"
            :class="statusClass(day.status)"
          >
            {{ t(statusKey(day.status)) }}
          </p>
          <ul class="divide-y divide-line">
            <li v-for="l in day.lessons" :key="l.lessonNo" class="row px-0">
              <span
                class="flex h-10 w-10 items-center justify-center rounded-xl bg-muted font-bold"
                >{{ l.lessonNo }}</span
              >
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium">{{ l.subject ?? t('att.wholeDay') }}</span>
                <span v-if="l.minutesLate" class="block text-sm text-fg-soft">{{
                  t('att.minutesLate', { n: l.minutesLate })
                }}</span>
              </span>
              <span
                class="rounded-lg px-2 py-1 text-sm font-semibold"
                :class="statusClass(l.category)"
                >{{ l.statusName }}</span
              >
            </li>
          </ul>
        </template>
      </StateBox>
    </BottomSheet>
  </div>
</template>
