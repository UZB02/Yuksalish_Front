<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Icon from '@/components/Icon.vue'
import StateBox from '@/components/StateBox.vue'
import { addMonths, monthOf, monthYear, todayTashkent, weekdayDayMonth } from '@/lib/dates'
import { useChildLoad } from '@/lib/load'
import type { ConductRecord } from '@/lib/types'

const { t } = useI18n()
const nowMonth = monthOf(todayTashkent())
const month = ref(nowMonth)
const { data, loading, error, hidden, reload } = useChildLoad<{
  month: string
  monthScore: number
  records: ConductRecord[]
}>((id) => `/parent/children/${id}/conduct?month=${month.value}`, {
  section: 'conduct',
  deps: () => month.value,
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
        <div class="card flex items-center justify-between">
          <p class="text-sm text-fg-soft">{{ t('conduct.monthScore') }}</p>
          <p class="text-4xl font-extrabold" :class="data.monthScore < 0 ? 'text-bad' : 'text-ok'">
            {{ data.monthScore > 0 ? '+' : '' }}{{ data.monthScore }}
          </p>
        </div>
        <p v-if="!data.records.length" class="card py-8 text-center text-fg-soft">
          {{ t('conduct.empty') }}
        </p>
        <ul v-else class="card divide-y divide-line p-0">
          <li v-for="(r, i) in data.records" :key="i" class="row">
            <span
              class="flex h-10 min-w-10 items-center justify-center rounded-xl px-2 text-lg font-bold"
              :class="r.value >= 0 ? 'bg-ok/15 text-ok' : 'bg-bad/15 text-bad'"
              >{{ r.value > 0 ? '+' : '' }}{{ r.value }}</span
            >
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium">{{ r.typeName }}</span>
              <span class="block text-sm text-fg-soft"
                >{{ weekdayDayMonth(r.date, t)
                }}<template v-if="r.teacherName"> · {{ r.teacherName }}</template></span
              >
              <span v-if="r.comment" class="block text-sm text-fg-soft">{{ r.comment }}</span>
            </span>
          </li>
        </ul>
      </template>
    </StateBox>
  </div>
</template>
