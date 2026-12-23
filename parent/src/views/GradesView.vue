<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import Icon from '@/components/Icon.vue'
import PageHead from '@/components/PageHead.vue'
import StateBox from '@/components/StateBox.vue'
import { addMonths, monthOf, todayTashkent } from '@/lib/dates'
import { useChildLoad } from '@/lib/load'
import type { GradesOverview } from '@/lib/types'
import { fmtAvg, gradeClass, periodLabel } from '@/lib/ui'
import { kids } from '@/stores/children'

const { t } = useI18n()
const period = ref('')
const { data, loading, error, hidden, reload } = useChildLoad<GradesOverview>(
  (id) =>
    `/parent/children/${id}/grades${period.value ? `?period=${encodeURIComponent(period.value)}` : ''}`,
  { section: 'grades', deps: () => period.value },
)

const options = computed(() => {
  const keys = (data.value?.options ?? []).map((o) => o.key)
  if (!keys.some((k) => k.startsWith('month:'))) {
    const cur = monthOf(todayTashkent())
    keys.push(`month:${addMonths(cur, -1)}`, `month:${cur}`)
  }
  return keys
})
const active = computed(() => data.value?.period.key ?? period.value)
// Taqsimot ustunlari 5/4/3/2: balandlik eng ko'p songa nisbatan
const dist = computed(() => {
  const d = data.value?.distribution
  if (!d || !data.value?.count) return null
  const max = Math.max(d['2'], d['3'], d['4'], d['5'], 1)
  return (['5', '4', '3', '2'] as const).map((k) => ({ k, n: d[k], h: (d[k] / max) * 100 }))
})
// O'tgan davr o'rtachasiga farq (ikkalasi ham bo'lsa)
const delta = computed(() => {
  const p = data.value?.previous
  const cur = data.value?.average
  if (!p || p.average == null || cur == null) return null
  const diff = Math.round((cur - p.average) * 10) / 10
  const arrow = diff > 0 ? '↑' : diff < 0 ? '↓' : '='
  return {
    text: `${arrow} ${fmtAvg(Math.abs(diff))} ${t(p.type === 'month' ? 'grades.vsPrevMonth' : 'grades.vsPrevQuarter')}`,
    down: diff < 0,
  }
})
// Progress: (o'rtacha - 2) / 3, 0..100%
const pct = (v: number | null) => (v == null ? 0 : Math.max(0, Math.min(100, ((v - 2) / 3) * 100)))
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('nav.grades')">
      <label class="relative block">
        <span class="sr-only">{{ t('grades.period') }}</span>
        <select
          class="min-h-11 appearance-none rounded-full bg-surface py-1 pl-4 pr-9 text-sm font-semibold shadow-sm"
          :value="active"
          @change="period = ($event.target as HTMLSelectElement).value"
        >
          <option v-for="k in options" :key="k" :value="k">{{ periodLabel(k, t) }}</option>
        </select>
        <Icon
          name="down"
          class="pointer-events-none absolute right-3 top-1/2 !h-4 !w-4 -translate-y-1/2 text-fg-soft"
        />
      </label>
    </PageHead>

    <RouterLink
      v-if="kids.summary?.reportCard === true"
      to="/report-card"
      class="btn-ghost w-full"
      data-testid="grades-report-card"
    >
      {{ t('report.button') }}
    </RouterLink>

    <StateBox :loading="loading && !data" :error="error" :hidden="hidden" @retry="reload">
      <template v-if="data">
        <section class="hero">
          <div class="flex items-end justify-between gap-3">
            <div>
              <p class="hero-sub text-sm">{{ t('grades.quarterAvg') }}</p>
              <p class="text-5xl font-extrabold">{{ fmtAvg(data.average) }}</p>
              <p
                v-if="delta"
                class="mt-1 text-sm font-semibold"
                :class="delta.down ? 'text-warn' : ''"
              >
                {{ delta.text }}
              </p>
            </div>
            <p class="hero-sub text-sm">{{ t('grades.count', { n: data.count }) }}</p>
          </div>
          <div
            v-if="dist"
            class="mt-4 grid grid-cols-4 items-end gap-2"
            role="img"
            :aria-label="`${t('grades.distribution')}: ${dist.map((x) => `${x.k} — ${x.n}`).join(', ')}`"
          >
            <div v-for="x in dist" :key="x.k" class="flex flex-col items-center gap-1">
              <span class="text-xs font-bold">{{ x.n }}</span>
              <span class="hero-in flex h-14 w-full items-end overflow-hidden">
                <span
                  class="block w-full rounded-lg"
                  :class="
                    x.k === '5' || x.k === '4' ? 'bg-brand-fg' : x.k === '3' ? 'bg-warn' : 'bg-bad'
                  "
                  :style="{ height: `${Math.max(x.h, x.n ? 8 : 0)}%` }"
                />
              </span>
              <span class="hero-sub text-xs">{{ x.k }}</span>
            </div>
          </div>
        </section>

        <p v-if="!data.subjects.length" class="card py-8 text-center text-fg-soft">
          {{ t('grades.empty') }}
        </p>
        <section v-else :aria-label="t('grades.subjects')">
          <h2 class="mb-2 text-sm font-semibold text-fg-soft">{{ t('grades.subjects') }}</h2>
          <ul class="space-y-2">
            <li v-for="s in data.subjects" :key="s.subjectId">
              <RouterLink :to="`/grades/${s.subjectId}?period=${active}`" class="card block p-3">
                <span class="flex items-center gap-3">
                  <span class="min-w-0 flex-1">
                    <span class="block truncate font-semibold">{{ s.name }}</span>
                    <span class="block text-xs text-fg-soft">{{
                      t('grades.count', { n: s.count })
                    }}</span>
                  </span>
                  <span
                    v-if="s.recent && s.recent.length"
                    class="flex shrink-0 gap-1"
                    :aria-label="t('grades.recent', { list: s.recent.join(', ') })"
                  >
                    <span
                      v-for="(v, i) in s.recent"
                      :key="i"
                      class="flex h-[22px] w-[22px] items-center justify-center rounded-md text-xs font-bold"
                      :class="gradeClass(v)"
                      aria-hidden="true"
                      >{{ v }}</span
                    >
                  </span>
                  <span
                    class="text-xl font-extrabold"
                    :class="s.average != null && s.average < 4 ? 'text-warn' : ''"
                    >{{ fmtAvg(s.average) }}</span
                  >
                  <Icon name="chevron" class="!h-5 !w-5 text-fg-soft" />
                </span>
                <span
                  class="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted"
                  aria-hidden="true"
                >
                  <span
                    class="block h-full rounded-full"
                    :class="s.average != null && s.average < 4 ? 'bg-warn' : 'bg-brand'"
                    :style="{ width: `${pct(s.average)}%` }"
                  />
                </span>
              </RouterLink>
            </li>
          </ul>
        </section>
      </template>
    </StateBox>
  </div>
</template>
