<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import Icon from '@/components/Icon.vue'
import PageHead from '@/components/PageHead.vue'
import StateBox from '@/components/StateBox.vue'
import { useChildLoad } from '@/lib/load'
import type { Rating } from '@/lib/types'

const { t } = useI18n()
const { data, loading, error, hidden, reload } = useChildLoad<Rating>(
  (id) => `/parent/children/${id}/rating`,
  { section: 'rating' },
)

const fmtScore = (n: number | null) => (n == null ? '—' : String(n).replace('.', ','))

// Server yangidan eskiga beradi; ustunlar chapdan o'ngga eskidan yangiga
const bars = computed(() =>
  (data.value?.history ?? [])
    .slice()
    .reverse()
    .map((h) => ({
      ...h,
      // o'rin qancha yuqori bo'lsa ustun shuncha baland (1-o'rin = to'liq)
      pct:
        h.rank != null && h.total
          ? Math.max(12, Math.round(((h.total - h.rank + 1) / h.total) * 100))
          : 0,
    })),
)
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('menu.rating')" back>
      <span v-if="data?.period.label" class="chip min-h-9 px-3">{{ data.period.label }}</span>
    </PageHead>

    <StateBox :loading="loading && !data" :error="error" :hidden="hidden" @retry="reload">
      <div v-if="data" class="space-y-4">
        <section v-if="data.rated" class="hero space-y-3">
          <div class="flex items-center gap-4">
            <span
              class="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full bg-brand-soft text-4xl font-extrabold text-brand"
              >{{ data.classRank ?? '—' }}</span
            >
            <div class="min-w-0">
              <p class="hero-sub text-sm">{{ t('rating.inClass') }}</p>
              <p class="text-lg font-bold leading-tight">
                {{
                  data.classTotal && data.classRank
                    ? t('rating.ofClass', { total: data.classTotal, n: data.classRank })
                    : '—'
                }}
              </p>
              <p
                v-if="data.change"
                class="mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold"
                :class="data.change > 0 ? 'bg-brand-soft text-brand' : 'bg-surface text-bad'"
              >
                <Icon name="up" class="!h-3.5 !w-3.5" :class="{ 'rotate-180': data.change < 0 }" />
                {{ t(data.change > 0 ? 'rating.up' : 'rating.down', { n: Math.abs(data.change) }) }}
              </p>
            </div>
          </div>
          <dl class="grid grid-cols-2 gap-2">
            <div class="hero-in px-3 py-2">
              <dt class="hero-sub text-xs">{{ t('rating.inSchoolShort') }}</dt>
              <dd class="text-xl font-bold">
                {{ data.schoolRank ? t('rating.place', { n: data.schoolRank }) : '—' }}
              </dd>
            </div>
            <div class="hero-in px-3 py-2">
              <dt class="hero-sub text-xs">{{ t('rating.score') }}</dt>
              <dd class="text-xl font-bold">{{ fmtScore(data.score) }}</dd>
            </div>
          </dl>
        </section>
        <p v-else class="card py-8 text-center text-fg-soft">{{ t('rating.notRated') }}</p>

        <section v-if="bars.length" class="space-y-2">
          <h2 class="text-lg font-bold">{{ t('rating.history') }}</h2>
          <ul class="card flex items-end gap-2 overflow-hidden" data-testid="rating-history">
            <li
              v-for="(b, i) in bars"
              :key="i"
              class="flex min-w-0 flex-1 flex-col items-center gap-1"
            >
              <span class="text-xs font-bold text-brand">{{
                b.rank != null ? t('rating.place', { n: b.rank }) : '—'
              }}</span>
              <span class="flex h-20 w-full max-w-12 items-end">
                <span
                  class="w-full rounded-lg"
                  :class="i === bars.length - 1 ? 'bg-brand-soft' : 'bg-muted'"
                  :style="{ height: `${b.pct}%` }"
                />
              </span>
              <span class="max-w-full truncate text-xs text-fg-soft">{{ b.label }}</span>
            </li>
          </ul>
        </section>
      </div>
    </StateBox>
  </div>
</template>
