<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Icon from '@/components/Icon.vue'
import PageHead from '@/components/PageHead.vue'
import StateBox from '@/components/StateBox.vue'
import { addMonths, dayMonth, monthOf, monthYear, todayTashkent } from '@/lib/dates'
import { useChildLoad } from '@/lib/load'
import type { ConductRecord } from '@/lib/types'

const { t } = useI18n()
const nowMonth = monthOf(todayTashkent())
const month = ref(nowMonth)
const { data, loading, error, hidden, reload } = useChildLoad<{
  month: string
  monthScore: number | null
  records: ConductRecord[]
}>((id) => `/parent/children/${id}/conduct?month=${month.value}`, {
  section: 'conduct',
  deps: () => month.value,
})

const num = (n: number | null) =>
  n == null ? '—' : `${n > 0 ? '+' : ''}${String(n).replace('.', ',')}`
const plus = computed(() => data.value?.records.filter((r) => r.value > 0).length ?? 0)
const minus = computed(() => data.value?.records.filter((r) => r.value < 0).length ?? 0)
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('menu.conduct')" back>
      <div class="flex items-center rounded-full border border-line bg-surface">
        <button
          type="button"
          class="flex h-10 w-9 items-center justify-center rounded-full"
          :aria-label="t('common.prevMonth')"
          @click="month = addMonths(month, -1)"
        >
          <Icon name="back" class="!h-4 !w-4" />
        </button>
        <span class="whitespace-nowrap text-sm font-semibold" aria-live="polite">{{
          monthYear(month, t)
        }}</span>
        <button
          type="button"
          class="flex h-10 w-9 items-center justify-center rounded-full disabled:opacity-30"
          :disabled="month >= nowMonth"
          :aria-label="t('common.nextMonth')"
          @click="month = addMonths(month, 1)"
        >
          <Icon name="chevron" class="!h-4 !w-4" />
        </button>
      </div>
    </PageHead>

    <StateBox :loading="loading && !data" :error="error" :hidden="hidden" @retry="reload">
      <div v-if="data" class="space-y-4">
        <section class="hero space-y-3">
          <div>
            <p class="hero-sub text-sm">{{ t('conduct.monthScore') }}</p>
            <p class="text-5xl font-extrabold leading-tight">{{ num(data.monthScore) }}</p>
          </div>
          <dl v-if="data.records.length" class="grid grid-cols-2 gap-2">
            <div class="hero-in px-3 py-2">
              <dt class="hero-sub text-xs">{{ t('conduct.plus') }}</dt>
              <dd class="text-xl font-bold">{{ t('conduct.count', { n: plus }) }}</dd>
            </div>
            <div class="hero-in px-3 py-2">
              <dt class="hero-sub text-xs">{{ t('conduct.minus') }}</dt>
              <dd class="text-xl font-bold">{{ t('conduct.count', { n: minus }) }}</dd>
            </div>
          </dl>
        </section>

        <section class="space-y-2">
          <h2 class="text-lg font-bold">{{ t('conduct.records') }}</h2>
          <p v-if="!data.records.length" class="card py-8 text-center text-fg-soft">
            {{ t('conduct.empty') }}
          </p>
          <ul v-else class="card divide-y divide-line px-1 py-1">
            <li v-for="(r, i) in data.records" :key="i" class="row py-3">
              <span
                class="flex h-10 min-w-10 items-center justify-center rounded-xl px-2 font-bold"
                :class="r.value >= 0 ? 'bg-brand-soft text-brand' : 'bg-bad/15 text-bad'"
                >{{ num(r.value) }}</span
              >
              <span class="min-w-0 flex-1">
                <span class="block font-semibold [overflow-wrap:anywhere]">{{ r.typeName }}</span>
                <span class="block text-sm text-fg-soft"
                  >{{ dayMonth(r.date, t)
                  }}<template v-if="r.teacherName"> · {{ r.teacherName }}</template></span
                >
                <span v-if="r.comment" class="block text-sm text-fg-soft">{{ r.comment }}</span>
              </span>
            </li>
          </ul>
        </section>

        <p class="rounded-2xl bg-muted px-4 py-3 text-sm text-fg-soft">{{ t('conduct.note') }}</p>
      </div>
    </StateBox>
  </div>
</template>
