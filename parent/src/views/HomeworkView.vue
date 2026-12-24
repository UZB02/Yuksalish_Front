<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AnnouncementLightbox from '@/components/AnnouncementLightbox.vue'
import Icon from '@/components/Icon.vue'
import PageHead from '@/components/PageHead.vue'
import StateBox from '@/components/StateBox.vue'
import { addDays, mondayOf, todayTashkent } from '@/lib/dates'
import { dayHeading, fileSize, groupByDue, shortDate, weekRange } from '@/lib/homework'
import { api } from '@/lib/http'
import { downloadImage, resolveImageUrl } from '@/lib/images'
import { useChildLoad } from '@/lib/load'
import type { HomeworkAttachment, HomeworkItem, HomeworkList } from '@/lib/types'
import { kids } from '@/stores/children'

const { t } = useI18n()
const today = todayTashkent()
// Yakshanbada keyingi hafta ochiladi ("ertaga" o'sha yerda)
const monday = ref(mondayOf(addDays(today, 1)))
const path = (id: string) =>
  `/parent/children/${id}/homework?from=${monday.value}&to=${addDays(monday.value, 6)}`
const { data, loading, error, hidden, reload } = useChildLoad<HomeworkList>(path, {
  section: 'homework',
  deps: () => monday.value,
})

const subject = ref('')
const items = computed(() => data.value?.items ?? [])
const subjects = computed(() => {
  const by = new Map(items.value.map((i) => [i.subject.id, i.subject.name]))
  return [...by].map(([id, name]) => ({ id, name }))
})
const groups = computed(() =>
  groupByDue(items.value.filter((i) => !subject.value || i.subject.id === subject.value)),
)
watch([monday, () => kids.currentId], () => {
  subject.value = ''
  viewer.value = null
  failed.value = false
})

/** Imzolangan havolalar 10 daqiqada eskiradi: skeletsiz yangilash, ko'pi bilan 30 s da bir marta */
let refreshedAt = 0
async function refresh(force = false) {
  const id = kids.currentId
  if (!id || (!force && Date.now() - refreshedAt < 30_000)) return
  refreshedAt = Date.now()
  const p = path(id)
  try {
    const r = await api<HomeworkList>(p)
    if (id === kids.currentId && p === path(id)) data.value = r
  } catch {
    /* eski ro'yxat qoladi */
  }
}

// ---------- Fayllar ----------
const viewer = ref<{ itemId: string; index: number } | null>(null)
const failed = ref(false)
const imagesOf = (i: HomeworkItem) => i.attachments.filter((a) => a.kind === 'image')
const docsOf = (i: HomeworkItem) => i.attachments.filter((a) => a.kind === 'pdf')
const viewed = computed(() => items.value.find((i) => i.id === viewer.value?.itemId) ?? null)
const viewedImages = computed(() =>
  viewed.value
    ? imagesOf(viewed.value).map((a) => ({
        id: a.id,
        url: a.url,
        thumbUrl: a.thumbUrl ?? a.url,
        w: 0,
        h: 0,
      }))
    : [],
)

async function download(item: HomeworkItem, att: HomeworkAttachment) {
  failed.value = false
  try {
    await downloadImage(resolveImageUrl(att.url), att.name)
  } catch {
    // havola eskirgan bo'lishi mumkin: ro'yxatni yangilab bir marta qayta urinamiz
    await refresh(true)
    const fresh = items.value
      .find((i) => i.id === item.id)
      ?.attachments.find((a) => a.id === att.id)
    try {
      if (!fresh) throw new Error('not found')
      await downloadImage(resolveImageUrl(fresh.url), fresh.name)
    } catch {
      failed.value = true
    }
  }
}
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('homework.title')" back no-bell />

    <div class="seg items-center">
      <button
        type="button"
        class="seg-btn !flex-none !px-4"
        :aria-label="t('common.prevWeek')"
        data-testid="hw-prev"
        @click="monday = addDays(monday, -7)"
      >
        <Icon name="back" class="!h-5 !w-5" />
      </button>
      <p class="flex-1 text-center text-sm font-semibold" aria-live="polite" data-testid="hw-week">
        {{ weekRange(monday, t) }}
      </p>
      <button
        type="button"
        class="seg-btn !flex-none !px-4"
        :aria-label="t('common.nextWeek')"
        data-testid="hw-next"
        @click="monday = addDays(monday, 7)"
      >
        <Icon name="chevron" class="!h-5 !w-5" />
      </button>
    </div>

    <StateBox
      :loading="loading"
      :error="error"
      :hidden="hidden"
      :empty="!items.length"
      :empty-text="t('homework.empty')"
      @retry="reload()"
    >
      <div class="space-y-4">
        <div
          v-if="subjects.length > 1"
          class="flex gap-2 overflow-x-auto pb-1"
          role="group"
          :aria-label="t('homework.subjects')"
        >
          <button
            v-for="s in [{ id: '', name: t('homework.allSubjects') }, ...subjects]"
            :key="s.id"
            type="button"
            class="chip"
            :class="subject === s.id ? 'chip-on' : ''"
            :aria-pressed="subject === s.id"
            :data-testid="`hw-subject-${s.id || 'all'}`"
            @click="subject = s.id"
          >
            {{ s.name }}
          </button>
        </div>

        <p v-if="failed" class="err" role="alert" data-testid="hw-file-error">
          {{ t('homework.downloadFailed') }}
        </p>

        <section v-for="g in groups" :key="g.date" class="space-y-2" data-testid="hw-day">
          <h2 class="px-1 text-xs font-bold uppercase tracking-wide text-fg-soft">
            {{ dayHeading(g.date, today, t) }}
          </h2>
          <article v-for="i in g.list" :key="i.id" class="card" data-testid="hw-item">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <h3 class="font-bold">{{ i.subject.name }}</h3>
                <p v-if="i.teacherName" class="text-xs text-fg-soft">{{ i.teacherName }}</p>
              </div>
              <span
                class="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand"
                >{{ t('homework.due', { date: shortDate(i.dueDate, t) }) }}</span
              >
            </div>
            <p class="mt-1.5 whitespace-pre-line text-sm [overflow-wrap:anywhere]">{{ i.text }}</p>
            <div v-if="i.attachments.length" class="mt-2 flex flex-wrap gap-2">
              <button
                v-for="(a, n) in imagesOf(i)"
                :key="a.id"
                type="button"
                class="h-14 w-20 overflow-hidden rounded-lg bg-muted"
                :aria-label="t('ann.img.open', { n: n + 1 })"
                data-testid="hw-image"
                @click="viewer = { itemId: i.id, index: n }"
              >
                <img
                  :src="resolveImageUrl(a.thumbUrl || a.url)"
                  alt=""
                  loading="lazy"
                  class="h-full w-full object-cover"
                  @error="refresh()"
                />
              </button>
              <button
                v-for="a in docsOf(i)"
                :key="a.id"
                type="button"
                class="flex min-h-11 max-w-full items-center gap-2 rounded-xl bg-muted px-3 text-left text-xs"
                :aria-label="t('homework.download', { name: a.name })"
                data-testid="hw-pdf"
                @click="download(i, a)"
              >
                <Icon name="doc" class="!h-4 !w-4" />
                <span class="min-w-0 truncate">{{ a.name }}</span>
                <span class="shrink-0 text-fg-soft">{{ fileSize(a.size) }}</span>
              </button>
            </div>
            <p v-if="i.edited" class="mt-1 text-xs text-fg-soft">{{ t('homework.edited') }}</p>
          </article>
        </section>
      </div>
    </StateBox>

    <AnnouncementLightbox
      v-if="viewer && viewedImages.length"
      v-model:index="viewer.index"
      :images="viewedImages"
      :title="viewed!.subject.name"
      @close="viewer = null"
      @expired="refresh()"
    />
  </div>
</template>
