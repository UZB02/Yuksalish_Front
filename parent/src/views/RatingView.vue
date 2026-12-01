<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import Icon from '@/components/Icon.vue'
import StateBox from '@/components/StateBox.vue'
import { useChildLoad } from '@/lib/load'
import type { Rating } from '@/lib/types'

const { t } = useI18n()
const { data, loading, error, hidden, reload } = useChildLoad<Rating>(
  (id) => `/parent/children/${id}/rating`,
  { section: 'rating' },
)
</script>

<template>
  <StateBox :loading="loading && !data" :error="error" :hidden="hidden" @retry="reload">
    <div v-if="data" class="space-y-4">
      <div v-if="data.rated" class="card text-center">
        <p class="text-sm text-fg-soft">{{ t('rating.inClass') }}</p>
        <p class="text-6xl font-extrabold text-brand">
          {{ data.classRank
          }}<span class="text-2xl font-medium text-fg-soft"> / {{ data.classTotal }}</span>
        </p>
        <p
          v-if="data.change"
          class="mt-2 inline-flex items-center gap-1 font-bold"
          :class="data.change > 0 ? 'text-ok' : 'text-bad'"
        >
          <Icon name="up" :class="{ 'rotate-180': data.change < 0 }" />
          {{ t(data.change > 0 ? 'rating.up' : 'rating.down', { n: Math.abs(data.change) }) }}
        </p>
        <dl class="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-3">
          <div>
            <dd class="text-xl font-bold">{{ data.schoolRank }} / {{ data.schoolTotal }}</dd>
            <dt class="text-xs text-fg-soft">{{ t('rating.inSchool') }}</dt>
          </div>
          <div>
            <dd class="text-xl font-bold">{{ data.score }}</dd>
            <dt class="text-xs text-fg-soft">{{ t('rating.score') }}</dt>
          </div>
        </dl>
      </div>
      <p v-else class="card py-8 text-center text-fg-soft">{{ t('rating.notRated') }}</p>

      <section v-if="data.history.length" class="card p-0">
        <h2 class="px-4 pt-3 text-sm font-medium text-fg-soft">{{ t('rating.history') }}</h2>
        <ul class="divide-y divide-line">
          <li v-for="(h, i) in data.history" :key="i" class="row">
            <span class="min-w-0 flex-1 truncate font-medium">{{ h.label }}</span>
            <span class="font-bold"
              >{{ h.rank ?? '—'
              }}<span v-if="h.total" class="text-sm font-normal text-fg-soft">
                / {{ h.total }}</span
              ></span
            >
          </li>
        </ul>
      </section>
    </div>
  </StateBox>
</template>
