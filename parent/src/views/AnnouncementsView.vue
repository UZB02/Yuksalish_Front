<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import PageHead from '@/components/PageHead.vue'
import StateBox from '@/components/StateBox.vue'
import { resolveImageUrl } from '@/lib/images'
import { audienceLabel, authorLabel, groupAnnouncements, listTime } from '@/lib/announcements'
import { dayMonth, toYmd } from '@/lib/dates'
import { apiPage } from '@/lib/http'
import type { Announcement, AnnouncementFilter, PageMeta } from '@/lib/types'
import { ann, refreshUnread } from '@/stores/announcements'

const { t } = useI18n()
const LIMIT = 30
const FILTERS: AnnouncementFilter[] = ['all', 'unread', 'important']

const filter = ref<AnnouncementFilter>('all')
const items = ref<Announcement[]>([])
const meta = ref<PageMeta | null>(null)
const loading = ref(false)
const more = ref(false)
const error = ref(false)
let seq = 0

async function load(page = 1, silent = false) {
  const mine = ++seq
  if (page === 1 && !silent) loading.value = true
  else more.value = true
  error.value = false
  try {
    const r = await apiPage<Announcement[], PageMeta>(
      `/parent/announcements?filter=${filter.value}&page=${page}&limit=${LIMIT}`,
    )
    if (mine !== seq) return
    items.value = page === 1 ? r.data : [...items.value, ...r.data]
    meta.value = r.meta
  } catch {
    if (mine !== seq) return
    if (page === 1) items.value = []
    error.value = true
  } finally {
    if (mine === seq) {
      loading.value = false
      more.value = false
    }
  }
}

/** Eskiz URL i (10 daqiqa) muddati o'tgan bo'lsa: ro'yxat bir marta jim yangilanadi */
const brokenThumbs = ref<Record<string, boolean>>({})
let thumbsRefreshed = false
function onThumbError(id: string) {
  brokenThumbs.value = { ...brokenThumbs.value, [id]: true }
  if (thumbsRefreshed) return
  thumbsRefreshed = true
  void load(1, true).then(() => {
    brokenThumbs.value = {}
  })
}

function setFilter(f: AnnouncementFilter) {
  if (f === filter.value) return
  filter.value = f
  void load()
}

onMounted(() => {
  void load()
  void refreshUnread()
})

const groups = computed(() => groupAnnouncements(items.value))
const hasMore = computed(() => !!meta.value && meta.value.page < meta.value.totalPages)
const emptyText = computed(() =>
  filter.value === 'unread'
    ? t('ann.emptyUnread')
    : filter.value === 'important'
      ? t('ann.emptyImportant')
      : t('ann.empty'),
)

/** Ro'yxatdagi ikkinchi qator: muddati o'tgan bo'lsa shu haqida, aks holda qisqa matn */
const preview = (a: Announcement) =>
  a.expired && a.expiresAt
    ? `${t('ann.expired')} · ${t('ann.validUntilShort', { date: dayMonth(toYmd(a.expiresAt), t) })}`
    : (a.excerpt ?? '')
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('ann.title')" back no-bell />

    <div class="flex flex-wrap gap-2" role="group" :aria-label="t('ann.filters')">
      <button
        v-for="f in FILTERS"
        :key="f"
        type="button"
        class="chip"
        :class="filter === f ? 'chip-on' : ''"
        :aria-pressed="filter === f"
        :data-testid="`ann-filter-${f}`"
        @click="setFilter(f)"
      >
        {{ t(`ann.filter.${f}`)
        }}<template v-if="f === 'unread' && ann.unread > 0"> · {{ ann.unread }}</template>
      </button>
    </div>

    <StateBox
      :loading="loading && !items.length"
      :error="error && !items.length"
      :empty="!loading && !error && !items.length"
      :empty-text="emptyText"
      @retry="load()"
    >
      <div class="space-y-4" data-testid="ann-list">
        <section v-for="g in groups" :key="g.group" :aria-label="t(`ann.group.${g.group}`)">
          <h2 class="mb-2 text-xs font-bold uppercase text-fg-soft">
            {{ t(`ann.group.${g.group}`) }}
          </h2>
          <ul class="space-y-2">
            <li v-for="a in g.items" :key="a.id">
              <RouterLink
                :to="`/announcements/${a.id}`"
                class="card flex gap-3"
                :class="[
                  a.read ? 'bg-muted/40' : 'border-2 border-brand',
                  a.expired ? 'opacity-70' : '',
                ]"
                :data-testid="`ann-item-${a.id}`"
                :data-unread="!a.read"
              >
                <span
                  v-if="a.thumbUrl"
                  class="relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-[14px] bg-muted"
                  data-testid="ann-thumb"
                >
                  <img
                    v-if="resolveImageUrl(a.thumbUrl) && !brokenThumbs[a.id]"
                    :src="resolveImageUrl(a.thumbUrl)"
                    alt=""
                    width="72"
                    height="72"
                    loading="lazy"
                    decoding="async"
                    class="h-full w-full object-cover"
                    @error="onThumbError(a.id)"
                  />
                  <span
                    v-if="(a.imageCount ?? 0) > 1"
                    class="absolute bottom-1 right-1 rounded-full bg-black/70 px-1.5 text-[10px] font-bold text-white"
                    :aria-label="t('ann.img.count', { n: a.imageCount })"
                    data-testid="ann-thumb-more"
                    >+{{ (a.imageCount ?? 1) - 1 }}</span
                  >
                </span>
                <span class="block min-w-0 flex-1 space-y-1">
                  <span class="flex items-center gap-2">
                    <span
                      v-if="!a.read"
                      class="h-2 w-2 shrink-0 rounded-full bg-brand"
                      :aria-label="t('ann.unreadDot')"
                      role="img"
                    />
                    <span
                      v-if="a.importance === 'important'"
                      class="rounded-full bg-bad/10 px-2 py-0.5 text-[11px] font-bold uppercase text-bad"
                      >{{ t('ann.important') }}</span
                    >
                    <span
                      v-else-if="a.audience.type === 'classes' && a.audience.classNames.length"
                      class="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-brand"
                      >{{ a.audience.classNames.join(', ') }}</span
                    >
                    <span class="flex-1" />
                    <span class="text-xs text-fg-soft">{{ listTime(a, t) }}</span>
                  </span>
                  <span
                    class="block font-bold leading-snug [overflow-wrap:anywhere]"
                    :class="a.read ? 'text-fg-soft' : ''"
                    >{{ a.title }}</span
                  >
                  <span class="line-clamp-2 block whitespace-pre-line text-sm text-fg-soft">{{
                    preview(a)
                  }}</span>
                  <span class="block text-xs font-medium text-brand">
                    {{ authorLabel(a, t)
                    }}<template v-if="audienceLabel(a, t)"> · {{ audienceLabel(a, t) }}</template>
                  </span>
                </span>
              </RouterLink>
            </li>
          </ul>
        </section>
        <button
          v-if="hasMore"
          type="button"
          class="btn-ghost w-full"
          :disabled="more"
          data-testid="ann-more"
          @click="load((meta?.page ?? 1) + 1)"
        >
          {{ t('ann.more') }}
        </button>
        <p v-if="error && items.length" class="err" role="alert">{{ t('err.generic') }}</p>
      </div>
    </StateBox>
  </div>
</template>
