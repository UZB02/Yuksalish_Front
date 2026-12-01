<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BottomSheet from '@/components/BottomSheet.vue'
import Icon from '@/components/Icon.vue'
import StateBox from '@/components/StateBox.vue'
import {
  addMonths,
  daysInMonth,
  monthOf,
  monthYear,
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
        { k: 'present', v: c.present, cls: 'text-ok' },
        { k: 'late', v: c.late, cls: 'text-warn' },
        { k: 'absent_excused', v: c.absent_excused, cls: 'text-brand' },
        { k: 'absent_unexcused', v: c.absent_unexcused, cls: 'text-bad' },
      ]
    : []
})
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <button
        type="button"
        class="flex h-12 w-12 items-center justify-center rounded-full"
        :aria-label="t('common.prevMonth')"
        @click="month = addMonths(month, -1)"
      >
        <Icon name="back" />
      </button>
      <h2 class="text-lg font-bold" aria-live="polite">{{ monthYear(month, t) }}</h2>
      <button
        type="button"
        class="flex h-12 w-12 items-center justify-center rounded-full disabled:opacity-30"
        :disabled="month >= nowMonth"
        :aria-label="t('common.nextMonth')"
        @click="month = addMonths(month, 1)"
      >
        <Icon name="chevron" />
      </button>
    </div>

    <StateBox :loading="loading && !data" :error="error" :hidden="hidden" @retry="reload">
      <template v-if="data">
        <div class="card">
          <p class="text-sm text-fg-soft">{{ t('att.rate') }}</p>
          <p class="text-4xl font-extrabold">{{ fmtPercent(data.rate) }}</p>
          <div class="mt-3 grid grid-cols-4 gap-2 text-center">
            <div v-for="c in counts" :key="c.k">
              <p class="text-2xl font-bold" :class="c.cls">{{ c.v }}</p>
              <p class="text-xs text-fg-soft">{{ t(`att.status.${c.k}`) }}</p>
            </div>
          </div>
        </div>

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
                class="flex aspect-square min-h-11 items-center justify-center rounded-xl text-sm font-bold"
                :class="statusClass(c.rec.status)"
                :aria-label="`${weekdayDayMonth(c.date, t)}: ${t(statusKey(c.rec.status))}`"
                @click="showDay(c.date)"
              >
                {{ c.day }}
              </button>
              <span
                v-else
                class="flex aspect-square min-h-11 items-center justify-center text-sm text-fg-soft"
                >{{ c.day }}</span
              >
            </template>
          </div>
        </div>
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
