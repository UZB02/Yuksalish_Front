<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import PageHead from '@/components/PageHead.vue'
import StateBox from '@/components/StateBox.vue'
import { dayMonth, toYmd } from '@/lib/dates'
import { apiPage, isNotFound } from '@/lib/http'
import type { PageMeta, Survey } from '@/lib/types'

const { t } = useI18n()
const LIMIT = 20

const items = ref<Survey[]>([])
const meta = ref<PageMeta | null>(null)
const loading = ref(true)
const more = ref(false)
const error = ref(false)
const off = ref(false)

async function load(page = 1) {
  if (page === 1) loading.value = true
  else more.value = true
  error.value = false
  off.value = false
  try {
    const r = await apiPage<Survey[], PageMeta>(`/parent/surveys?page=${page}&limit=${LIMIT}`)
    items.value = page === 1 ? r.data : [...items.value, ...r.data]
    meta.value = r.meta
  } catch (e) {
    // 404: sozlamada o'chiq
    if (isNotFound(e)) off.value = true
    else error.value = true
  } finally {
    loading.value = false
    more.value = false
  }
}
onMounted(() => void load())

const hasMore = computed(() => !!meta.value && meta.value.page < meta.value.totalPages)

const tag = (s: Survey) => (s.answered ? 'sent' : s.state === 'active' ? 'new' : 'ended')

const info = (s: Survey) =>
  [
    s.answered
      ? t('surveys.answeredInfo')
      : s.closesAt
        ? t('surveys.deadline', { date: dayMonth(toYmd(s.closesAt), t) })
        : '',
    t('surveys.questionCount', { n: s.questionCount }),
    s.anonymous ? t('surveys.anonymous') : '',
  ]
    .filter(Boolean)
    .join(' · ')
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('surveys.title')" back no-bell />

    <StateBox
      :loading="loading"
      :hidden="off"
      :error="error && !items.length"
      :empty="!error && !items.length"
      :empty-text="t('surveys.empty')"
      @retry="load()"
    >
      <div class="space-y-2">
        <ul class="space-y-2">
          <li v-for="s in items" :key="s.id">
            <RouterLink
              :to="`/surveys/${s.id}`"
              class="card flex items-center justify-between gap-3"
              :class="tag(s) === 'new' ? '' : 'opacity-75'"
              :data-testid="`survey-item-${s.id}`"
            >
              <span class="min-w-0 flex-1">
                <span class="block font-bold leading-snug [overflow-wrap:anywhere]">{{
                  s.title
                }}</span>
                <span class="block text-xs text-fg-soft">{{ info(s) }}</span>
              </span>
              <span
                class="shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold"
                :class="tag(s) === 'new' ? 'bg-brand-soft text-brand' : 'bg-muted text-fg-soft'"
                data-testid="survey-tag"
                ><template v-if="tag(s) === 'sent'">✓ </template
                >{{ t(`surveys.tag.${tag(s)}`) }}</span
              >
            </RouterLink>
          </li>
        </ul>
        <button
          v-if="hasMore"
          type="button"
          class="btn-ghost w-full"
          :disabled="more"
          data-testid="surveys-more"
          @click="load((meta?.page ?? 1) + 1)"
        >
          {{ t('surveys.more') }}
        </button>
        <p v-if="error && items.length" class="err" role="alert">{{ t('err.generic') }}</p>
      </div>
    </StateBox>
  </div>
</template>
